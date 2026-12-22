// Сюжетка: у истории — текущая линия из 3–5 битов (ключевых поворотов) с прогресс-баром в Сцене.
// Модель знает следующий бит и ведёт к нему в своём темпе; Летописец отмечает, когда бит достигнут.
// Чеховское ружьё: деталь закладывается заранее мимоходом (на один ответ), а когда сюжетка дошла до нужного бита —
// выстреливает. Закрыла сюжетку — Летописец предлагает 3 идеи, что дальше (тихая, напряжённая, неожиданная).

import { wholePost } from './reply.js';
let A = null;
export function initArcs(api) { A = api; }

const esc = (v) => A.esc(v);
const SIZE = { main: 'главное', side: 'побочное', short: 'мелочь' };
const pad2 = (n) => String(n).padStart(2, '0');
const ymdOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
/** Сегодня по истории — YYYY-MM-DD или ''. */
function todayYmd() { try { const d = A.parseDate(A.worldState()?.timestamp?.story_date); return d && !isNaN(d) ? ymdOf(d) : ''; } catch { return ''; } }
const dmy = (s) => { const [, m, d] = String(s).split('-'); return `${d}.${m}`; };
const overdue = (g, t = todayYmd()) => !!(g.due && t && g.due < t && g.fired == null);
const userName = () => A.canonName(A.ctx().name1) || A.ctx().name1 || 'игрок';

function M() {
    const cm = A.chatMeta();
    if (!cm.arc || typeof cm.arc !== 'object') cm.arc = {};
    const a = cm.arc;
    if (!Array.isArray(a.past)) a.past = [];
    if (!Array.isArray(a.next)) a.next = [];
    if (!Number.isFinite(a.seq)) a.seq = 0;
    if (a.blind === undefined) a.blind = false;   // 0.88: следующие сюжетки — сюрпризом (Life выбирает сама, биты спрятаны)
    return a;
}
// 0.88: подсмотреть спрятанную сюжетку — только до перезагрузки, в чат не пишется
const peek = new Set();
const hidden = (c) => !!(c?.hid && !peek.has(c.id));
export const arcNow = () => (A?.hasChat?.() ? M().cur || null : null);

const aiCount = (from) => { const chat = A.chatArr(); let n = 0; for (let i = Math.max(0, from + 1); i < chat.length; i++) if (chat[i] && !chat[i].is_user && !chat[i].is_system) n++; return n; };
const doneCount = (a) => a.beats.filter(b => b.done != null).length;
const nextBeat = (a) => a.beats.find(b => b.done == null) || null;

// ───────────── контекст для модели-сценариста ─────────────

function context() {
    const st = A.worldState();
    const here = (st.scene?.characters_present || []).map(A.canonName);
    const chat = A.chatArr();
    let last = '';
    for (let i = chat.length - 1; i >= 0 && !last; i--) if (chat[i] && !chat[i].is_system) last = wholePost(A.plainText(chat[i].mes), 12000);
    const chips = [];
    for (let i = chat.length - 1; i >= 0 && chips.length < 14; i--) { const c = A.chronOf(i)?.chips?.[0]; if (c) chips.unshift(c); }
    const days = A.daysBrief?.() || '';
    const people = (A.peopleList?.() || []).slice(0, 24).map(p => `${p.name}${p.role ? ` — ${p.role}` : ''}`).join('; ');
    const secrets = (A.secretsState?.() || []).slice(-6).map(s => s.text).filter(Boolean).join('; ');
    const past = M().past.slice(-6).map(p => p.title).join('; ');
    return [`Игрок пишет за: ${userName()}`, here.length ? `В сцене: ${here.join(', ')}` : '', st.scene?.location ? `Место: ${st.scene.location}` : '',
        [st.timestamp?.story_date, st.timestamp?.story_time].filter(Boolean).length ? `Время: ${[st.timestamp?.story_date, st.timestamp?.story_time].filter(Boolean).join(' ')}` : '',
        days ? `Последние дни:\n${days}` : '', chips.length ? `Недавно:\n${chips.join('\n')}` : '', people ? `Известные люди: ${people}` : '', secrets ? `Тайны: ${secrets}` : '',
        past ? `Прошлые сюжетки (не повторять): ${past}` : '', last ? `Последний пост:\n${last}` : ''].filter(Boolean).join('\n\n');
}

const PLAN_SYSTEM = `Ты сценарист длинной литературной ролевой истории на русском. Игрок задаёт сюжетку — линию на ближайшее время.
Разложи её на 3–5 битов: ключевые повороты по порядку, каждый 6–14 слов, конкретно (кто, что делает, что меняется). Биты — направление, не сценарий: между ними живая игра; без финального «и жили счастливо»; не решай за игрока его поступки и чувства.
Добавь 1–2 чеховских ружья: деталь, которую надо заложить заранее, мимоходом (setup, 5–12 слов), и как она выстрелит потом (payoff, 5–12 слов), и к какому биту (beat — номер бита, не первого).
У ружья может быть срок: due_days — через сколько дней истории оно должно выстрелить, если в истории есть срок (ультиматум, дата, ожидание) или так задумано, иначе 0; size — вес нити: main (главное), side (побочное), short (мелочь).
Опирайся на то, что уже есть в истории. Ответь только JSON: {"title":"2–5 слов","beats":["…"],"guns":[{"setup":"…","payoff":"…","beat":2,"due_days":0,"size":"side"}]}`;

const NEXT_SYSTEM = `Ты сценарист длинной литературной ролевой истории на русском. Сюжетка закрыта — предложи 3 идеи следующей: разных по тону — одна тихая (быт, близость, отдых), одна напряжённая (опасность, работа, прошлое догоняет), одна неожиданная.
Каждая — название 2–5 слов и одно предложение, о чём. Опирайся на открытые нити: последние дни, обещания, тайны, люди; не повторяй прошлые сюжетки; не решай за игрока.
Ответь только JSON: {"next":[{"title":"…","why":"…"}]}`;

const dueAfter = (t, n) => { const d = new Date(`${t}T12:00:00`); d.setDate(d.getDate() + n); return ymdOf(d); };
/** Дата через n дней истории (YYYY-MM-DD) или ''. */
function dueIn(n) {
    const t = todayYmd();
    if (!t || !(n > 0)) return '';
    const d = new Date(`${t}T12:00:00`); d.setDate(d.getDate() + Math.round(n));
    return ymdOf(d);
}

function mkArc(j, title, by) {
    const a = M();
    const beats = (Array.isArray(j?.beats) ? j.beats : []).map(t => String(t || '').trim().slice(0, 160)).filter(Boolean).slice(0, 6).map(t => ({ t, done: null }));
    if (!beats.length) throw new Error('Летописец не прислал битов — попробуй ещё раз');
    const guns = (Array.isArray(j?.guns) ? j.guns : []).slice(0, 3).map(g => ({
        id: ++a.seq, t: String(g?.setup || g?.t || '').trim().slice(0, 140), pay: String(g?.payoff || g?.pay || '').trim().slice(0, 140),
        beat: Math.max(1, Math.min(beats.length, Math.round(Number(g?.beat) || beats.length))), planted: null, fired: null, arm: '',
        size: SIZE[String(g?.size)] ? String(g.size) : '', due: dueIn(Number(g?.due_days)),
    })).filter(g => g.t && g.pay);
    return { id: ++a.seq, title: String(title || j?.title || 'Сюжетка').trim().slice(0, 80), beats, guns, at: A.lastAiIndex(), by };
}

export async function planArc(title, opts = {}) {
    const wrap = (m) => (A.withStory ? A.withStory(m, { world: true, max: 9000 }) : m);
    const out = await A.askModel(wrap([{ role: 'system', content: PLAN_SYSTEM }, { role: 'user', content: `Сюжетка: ${title}\n\n${context()}` }]), 1400);
    const j = A.extractJson(out);
    const a = M();
    if (a.cur) closeArc(false);
    a.cur = mkArc(j, title || j?.title, 'ai');
    if (opts.hid) a.cur.hid = true;
    a.next = [];
    A.saveMeta();
    A.updatePrompt();
    return a.cur;
}

function closeArc(withNext = true) {
    const a = M();
    if (!a.cur) return;
    a.past.push({ title: a.cur.title, beats: a.cur.beats.length, done: doneCount(a.cur), at: A.lastAiIndex(), guns: a.cur.guns.map(g => ({ t: g.t, pay: g.pay, planted: g.planted, fired: g.fired, due: g.due || '', size: g.size || '' })) });
    if (a.past.length > 12) a.past = a.past.slice(-12);
    a.cur = null;
    A.saveMeta();
    A.updatePrompt();
    if (withNext) suggestNext().catch(e => console.warn('[Life] что дальше', e));
}

export async function suggestNext(force = false) {
    const out = await A.askModel(A.withStory ? A.withStory([{ role: 'system', content: NEXT_SYSTEM }, { role: 'user', content: context() }], { world: true, max: 9000 }) : [{ role: 'system', content: NEXT_SYSTEM }, { role: 'user', content: context() }], 900);
    const j = A.extractJson(out);
    const list = (Array.isArray(j?.next) ? j.next : []).map(x => ({ title: String(x?.title || '').trim().slice(0, 60), why: String(x?.why || '').trim().slice(0, 200) })).filter(x => x.title).slice(0, 3);
    M().next = list;
    A.saveMeta();
    // 0.88 (Secret Plot у Marinara): сюрпризом — Life сама берёт одну из идей и прячет биты
    if ((M().blind || force) && list.length && !M().cur) {
        const x = list[Math.floor(Math.random() * list.length)];
        await planArc(`${x.title}: ${x.why}`, { hid: true });
        if (M().cur) M().cur.title = x.title;
        M().next = [];
        A.saveMeta();
        A.toast('info', 'Следующая сюжетка — сюрприз: Life выбрала сама и спрятала биты. Подсмотреть — в Сцене.', '🙈 Сюжетка', { timeOut: 5000 });
    }
    A.render?.();
    return list;
}

// ───────────── заметки модели ─────────────

function arcPromptMain(type) {
    const a = arcNow();
    if (!a || type === 'quiet' || type === 'impersonate') return '';
    const nb = nextBeat(a);
    if (!nb) return '';
    const live = a.guns.filter(g => g.planted != null && g.fired == null);
    const late = a.guns.filter(g => overdue(g) && g.planted != null && g.arm !== 'fire');
    const soon = a.guns.filter(g => g.due && g.fired == null && !overdue(g));
    const dl = [late.length ? ` Просрочено: ${late.map(g => `«${g.t}» — должно было выстрелить к ${dmy(g.due)}`).join('; ')} — эта нить просит развязки.` : '', soon.length ? ` Сроки: ${soon.map(g => `«${g.t}» — до ${dmy(g.due)}${g.size === 'main' ? ' (главное)' : ''}`).join('; ')}.` : ''].join('');
    const t0 = todayYmd();
    const due = nb.due ? (t0 && nb.due < t0 ? ` По плану он был к ${dmy(nb.due)} — уже пора, но не скомкай.` : ` По плану — к ${dmy(nb.due)}.`) : '';
    const note = `[Сюжетка «${a.title}»: пройдено ${doneCount(a)} из ${a.beats.length}. Следующий бит: «${nb.t}»${due} — веди к нему естественно и в своём темпе (не обязательно в этом ответе), не объявляй его, не перескакивай и не закрывай сюжетку раньше времени; если ${A.shortName(userName())} свернёт в сторону — подстраивайся.${live.length ? ` Заложено и ещё не выстрелило: ${live.map(g => `«${g.t}»`).join('; ')} — держи в уме.` : ''}]`;
    const pl = pultNote(a, nb);
    const tail = [dl, pl].join('');
    return tail && note.endsWith(']') ? `${note.slice(0, -1)}${tail}]` : note;
}

// ───────────── Пульт мастера (0.80): куда ведём ─────────────

const PACE = { slow: ' Темп — медленно: не торопись к биту, сначала проживи то, что есть сейчас; к нему — не раньше чем через несколько ответов.', fast: ' Темп — быстрее: веди к этому биту уже в ближайшие один-два ответа, без спешки внутри сцены, но не отклоняясь.' };
function pultNote(a, nb) {
    const out = [];
    if (PACE[a.pace]) out.push(PACE[a.pace]);
    const left = holdLeft(a);
    if (left > 0) out.push(` Бит «${nb.t}» — не раньше чем через ${left} ${A.plural ? A.plural(left, 'ответ', 'ответа', 'ответов') : 'ответов'}: пока только подводи, не случай его.`);
    const subs = (a.subs || []).filter(x => !x.done && x.t);
    if (subs.length) out.push(` Подзадачи к биту (по одной, по ходу сцены): ${subs.map(x => `«${x.t}»`).join('; ')}.`);
    return out.join('');
}
const holdLeft = (a) => (a?.hold && Number.isFinite(a.hold.from) ? Math.max(0, a.hold.n - aiCount(a.hold.from)) : 0);

/** Для пульта: что с сюжеткой сейчас. */
export function arcPultInfo() {
    const a = arcNow();
    if (!a) return null;
    const nb = nextBeat(a);
    return { title: a.title, done: doneCount(a), total: a.beats.length, next: nb?.t || '', pace: a.pace || '', hold: holdLeft(a), subs: (a.subs || []).slice(0, 8), surprise: !!a.surprise, guns: a.guns.length, hid: hidden(a) };
}
/** Пульт: pace (slow|fast|''), hold (n ответов, 0 — снять), surprise (взвести/снять), sub-add (текст), sub-done/sub-del (номер). */
export function arcPultSet(k, v) {
    const a = arcNow();
    if (!a) return false;
    if (k === 'pace') a.pace = PACE[v] ? v : '';
    if (k === 'hold') a.hold = Number(v) > 0 ? { n: Math.round(Number(v)), from: A.lastAiIndex() } : null;
    if (k === 'surprise') a.surprise = !!v;
    if (!Array.isArray(a.subs)) a.subs = [];
    if (k === 'sub-add' && String(v || '').trim()) a.subs.push({ t: String(v).trim().slice(0, 140), done: false });
    if (k === 'sub-done' && a.subs[Number(v)]) a.subs[Number(v)].done = !a.subs[Number(v)].done;
    if (k === 'sub-del') a.subs.splice(Number(v), 1);
    if (a.subs.length > 8) a.subs = a.subs.slice(-8);
    A.saveMeta();
    A.updatePrompt();
    return true;
}
/** Пульт: повесить ружьё (запоминающийся элемент жанра) в текущую сюжетку. */
export function arcGunAdd(t, pay, beat = 0) {
    const a = arcNow();
    if (!a) return null;
    const m = M();
    const g = { id: ++m.seq, t: String(t || '').trim().slice(0, 140), pay: String(pay || '').trim().slice(0, 140), beat: Math.max(1, Math.min(a.beats.length, Math.round(Number(beat) || a.beats.length))), planted: null, fired: null, arm: '', size: 'main', due: '' };
    if (!g.t || !g.pay) return null;
    a.guns.push(g);
    A.saveMeta();
    A.updatePrompt();
    return g;
}

/** Ружьё на один ответ (в самый конец промпта). consume — генерация пошла. */
export function arcOnce(type, consume = false) {
    const a = arcNow();
    if (!a || type === 'quiet' || type === 'impersonate' || type === 'continue') return '';
    const L = A.chatArr().length;
    const R = type === 'swipe' ? L - 1 : L;
    const out = [];
    for (const g of a.guns) {
        const redo = g.sent != null && ((type === 'swipe' && L - 1 === g.sent) || (type === 'regenerate' && L === g.sent));
        if (!g.arm && !redo) continue;
        const kind = g.arm || g.sentKind;
        if (kind === 'plant') out.push(`[Чеховское ружьё — в этом ответе мимоходом заложи деталь: «${g.t}». Как фон, одной фразой, без акцента и без объяснений; позже она выстрелит.]`);
        if (kind === 'fire') out.push(`[Пора: выстреливает ружьё, заложенное раньше${g.planted != null ? ` (#${g.planted})` : ''}: «${g.t}» → «${g.pay}». Пусть это случится в этом ответе — естественно, из сцены.]`);
        if (consume && g.arm) {
            g.sent = R; g.sentKind = g.arm;
            if (g.arm === 'plant') g.planted = R;
            if (g.arm === 'fire') g.fired = R;
            g.arm = '';
        }
    }
    if (a.surprise || (a.surpriseAt != null && ((type === 'swipe' && L - 1 === a.surpriseAt) || (type === 'regenerate' && L === a.surpriseAt)))) {
        out.push(`[Бит-сюрприз (заказала ${A.shortName(userName())}): в этом ответе на пути к биту «${nextBeat(a)?.t || a.title}» случается неожиданный поворот, которого никто не ждал, — в тоне сюжетки, с причиной из уже установленного и с последствием. Не перескакивай сам бит.]`);
        if (consume && a.surprise) { a.surprise = false; a.surpriseAt = R; }
    }
    if (consume && out.length) A.saveMeta();
    return out.join('\n');
}

// ───────────── Летописец ─────────────

export function arcChron() {
    const a = arcNow();
    if (!a || !nextBeat(a)) return null;
    return {
        key: '"arc": {"beat": 0, "fired": []}',
        rule: `\n\narc — сюжетка «${a.title}» (строка «Сюжетка»): beat — номер бита, который ДОСТИГНУТ в этом посте (событие правда случилось), иначе 0; fired — номера ружей, которые в этом посте выстрелили сами (по смыслу), иначе [].`,
        input: `Сюжетка «${a.title}». Биты: ${a.beats.map((b, n) => `${n + 1}) ${b.t}${b.done != null ? ' (уже было)' : ''}`).join('; ')}.${a.guns.some(g => g.planted != null && g.fired == null) ? ` Ружья: ${a.guns.filter(g => g.planted != null && g.fired == null).map(g => `${g.id}) ${g.t} → ${g.pay}`).join('; ')}.` : ''}`,
        tokens: 50,
    };
}

export function arcAfterPost(i, j) {
    const a = arcNow();
    if (!a) return;
    // свайп этого же поста — откатить то, что он отметил
    for (const b of a.beats) if (b.done === i && b.auto) { b.done = null; delete b.auto; }
    for (const g of a.guns) if (g.fired === i && g.autoFire) { g.fired = null; delete g.autoFire; }
    const n = Math.round(Number(j?.arc?.beat) || 0);
    if (n >= 1 && n <= a.beats.length) {
        for (let k = 0; k < n; k++) if (a.beats[k].done == null) { a.beats[k].done = i; a.beats[k].auto = true; }
        A.toast('info', `${esc(a.beats[n - 1].t)}`, `✦ Сюжетка: бит ${n} из ${a.beats.length}`, { timeOut: 3500 });
    }
    for (const id of Array.isArray(j?.arc?.fired) ? j.arc.fired : []) {
        const g = a.guns.find(x => x.id === Number(id));
        if (g && g.planted != null && g.fired == null) { g.fired = i; g.autoFire = true; }
    }
    // взвести ружья: заложить — через пару ответов после начала / прошлого ружья; выстрелить — когда дошли до его бита
    if (!a.guns.some(g => g.arm)) {
        const since = Math.max(a.at ?? -1, ...a.guns.map(g => g.planted ?? -1));
        const toPlant = a.guns.find(g => g.planted == null);
        const done = doneCount(a);
        const t = todayYmd();
        const lateFire = a.guns.find(g => overdue(g, t) && g.planted != null && aiCount(g.planted) >= 2);
        const soonPlant = a.guns.find(g => g.due && g.planted == null && t && g.due <= dueAfter(t, 1));
        const toFire = lateFire || a.guns.find(g => g.planted != null && g.fired == null && done >= g.beat - 1 && aiCount(g.planted) >= 4);
        if (toFire) toFire.arm = 'fire';
        else if (soonPlant) soonPlant.arm = 'plant';
        else if (toPlant && aiCount(since) >= 2) toPlant.arm = 'plant';
    }
    if (!nextBeat(a)) {
        A.toast('success', `«${esc(a.title)}» — все биты пройдены. Летописец придумает, что дальше.`, '✦ Сюжетка закрыта', { timeOut: 6000 });
        closeArc(true);
        return;
    }
    A.saveMeta();
}

/** Сроки ружей — в Календарь (через мост). */
export function arcCalEvents(from, to) {
    const a = arcNow();
    if (!a) return [];
    // 🙈 сюрприз: в Календаре — только что срок есть, без названий (иначе Календарь проговорится)
    const hid = hidden(a);
    const guns = a.guns.filter(g => g.due && g.due >= from && g.due <= to).map(g => ({ key: `gun:${a.id}:${g.id}`, d: g.due, title: hid ? '🔫 ружьё-сюрприз' : `🔫 ${g.t}${g.size === 'main' ? ' (главное)' : ''}`, kind: 'deadline', st: g.fired != null ? 'done' : 'open' }));
    // 0.89: плановая дата бита — тоже в Календарь
    const beats = a.beats.map((b, n) => ({ b, n })).filter(({ b }) => b.due && b.due >= from && b.due <= to).map(({ b, n }) => ({ key: `beat:${a.id}:${n}`, d: b.due, title: hid ? '▸ бит-сюрприз' : `▸ ${b.t}`, kind: 'plan', st: b.done != null ? 'done' : 'open' }));
    return [...guns, ...beats];
}

/** Для архива: ружья текущей и прошлых сюжеток. */
export function arcGunsHistory() {
    const a = A?.hasChat?.() ? M() : null;
    if (!a) return [];
    const out = [];
    for (const p of a.past || []) for (const g of p.guns || []) out.push({ ...g, arc: p.title, closed: true });
    if (a.cur) for (const g of a.cur.guns) out.push({ t: g.t, pay: g.pay, planted: g.planted, fired: g.fired, due: g.due || '', size: g.size || '', arc: a.cur.title, closed: false });
    return out;
}

// ───────────── вид: Сцена ─────────────

function arcSceneMain() {
    if (!A?.hasChat?.()) return '';
    const a = M();
    const c = a.cur;
    if (!c) {
        return `${A.sec('Сюжетка', a.next.length ? 'что дальше' : '')}
        ${a.next.length ? `<div class="lf-arc-next">${a.next.map((x, n) => `<button class="lf-arc-idea" data-act="arc-pick" data-n="${n}"><b>${esc(x.title)}</b><small>${esc(x.why)}</small></button>`).join('')}</div>` : ''}
        <div class="lf-actions"><button class="lf-btn" data-act="arc-new">${A.icon('plus')} Своя сюжетка</button>${a.past.length && !a.next.length && !a.blind ? `<button class="lf-btn" data-act="arc-ideas">${A.icon('sparkles')} Что дальше?</button>` : ''}<button class="lf-btn" data-act="arc-surprise">🙈 Сюрприз</button></div>
        <div class="lf-chips wrap sm"><button class="lf-chip${a.blind ? ' on' : ''}" data-act="arc-blind">🙈 Следующие — сюрпризом</button></div>`;
    }
    if (hidden(c)) return hiddenHtml(a, c);
    const d = doneCount(c);
    const nb = nextBeat(c);
    const gunSt = (g) => g.fired != null ? `💥 выстрелило · #${g.fired}` : g.arm === 'fire' ? '🔫 выстрелит в следующем ответе' : g.planted != null ? `🔫 заложено · #${g.planted}` : g.arm === 'plant' ? '🌱 заложится в следующем ответе' : `ждёт · к биту ${g.beat}`;
    return `${A.sec('Сюжетка', `${d} из ${c.beats.length}`)}
    <section class="lf-arc">
        ${c.poster ? `<button class="lf-arc-poster" data-act="lightbox" data-src="${esc(c.poster)}" style="background-image:url('${esc(c.poster)}')"><span>${esc(c.title)}</span></button>` : ''}
        <header><b>${esc(c.title)}</b><button class="lf-iconbtn sm" data-act="arc-edit" title="Поправить">${A.icon('pencil')}</button></header>
        <div class="lf-arc-bar">${c.beats.map((b, n) => `<button class="lf-arc-dot${b.done != null ? ' done' : b === nb ? ' next' : ''}" data-act="arc-beat" data-n="${n}" title="${esc(b.t)}"><i></i></button>`).join('<span class="lf-arc-line"></span>')}</div>
        <ol class="lf-arc-beats">${c.beats.map((b, n) => { const st = b.done != null ? 'было' : b === nb ? 'идёт' : 'будет'; const late = b.done == null && b.due && b.due < (todayYmd() || '9999'); return `<li class="${b.done != null ? 'done' : b === nb ? 'next' : ''}"><button data-act="arc-beat" data-n="${n}"><em class="lf-arc-st">${st}</em> ${esc(b.t)}${b.done != null ? ` <i>#${b.done}</i>` : ''}${b.due && b.done == null ? ` <small class="${late ? 'late' : ''}">${late ? 'просрочено с ' : 'к '}${dmy(b.due)}</small>` : ''}</button><button class="lf-iconbtn sm" data-act="arc-beat-due" data-n="${n}" title="плановая дата">${A.icon('calendar')}</button></li>`; }).join('')}</ol>
        ${c.guns.length ? `<div class="lf-arc-guns">${c.guns.map(g => `<div class="lf-arc-gun${g.fired != null ? ' fired' : ''}">
            <div><b>${g.size ? `<i class="lf-arc-sz ${g.size}">${SIZE[g.size]}</i> ` : ''}${esc(g.t)}</b><small>→ ${esc(g.pay)}</small><small class="st">${gunSt(g)}${g.due && g.fired == null ? ` · ${overdue(g) ? `<em class="late">просрочено с ${dmy(g.due)}</em>` : `срок ${dmy(g.due)}`}` : ''}</small></div>
            ${g.fired == null ? `<button class="lf-iconbtn sm" data-act="arc-gun-due" data-id="${g.id}" title="срок и вес">${A.icon('calendar')}</button>` : ''}
            ${g.fired == null ? `<button class="lf-chip" data-act="arc-gun" data-id="${g.id}">${g.planted == null ? (g.arm === 'plant' ? 'не сейчас' : 'Заложить') : (g.arm === 'fire' ? 'не сейчас' : 'Выстрелить')}</button>` : ''}
        </div>`).join('')}</div>` : ''}
        <div class="lf-actions tight">${c.hid ? '<button class="lf-btn" data-act="arc-peek">🙈 Спрятать</button>' : ''}<button class="lf-btn" data-act="arc-gun-add">${A.icon('plus')} Ружьё</button><button class="lf-btn" data-act="arc-poster">${A.icon('film')} ${c.poster ? 'Другой постер' : 'Постер'}</button><button class="lf-btn ghost" data-act="arc-close">${A.icon('check')} Закрыть сюжетку</button></div>
    </section>`;
}

// ───────────── 0.90: ружья из истории ─────────────
// «Найти обещания и ружья во всём чате» (threads.js) кладёт сюда то, что в истории заложено и ещё не выстрелило.
// Живут отдельно от сюжетки (сюжетки сменяются, а ружьё висит), модели — строкой, не больше четырёх свежих.
// «💥 выстрелило» — уходит в «Выстрелило» (не стирается), «✕ не ружьё» — прячется.
function loose() { const a = M(); if (!Array.isArray(a.loose)) a.loose = []; return a.loose; }
const lwords = (t) => String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9 ]/gi, ' ').split(/\s+/).filter(w => w.length > 3).map(w => w.slice(0, 5));
const lsim = (a, b) => { const x = new Set(lwords(a)), y = lwords(b); return !!x.size && !!y.length && y.filter(w => x.has(w)).length / Math.min(x.size, y.length) >= 0.6; };
/** Положить ружьё из истории. null — такое уже есть (здесь или в текущей сюжетке). */
export function arcLooseAdd(g) {
    if (!A?.hasChat?.()) return null;
    const t = String(g?.t || '').trim().slice(0, 140), pay = String(g?.pay || '').trim().slice(0, 120);
    if (!t) return null;
    const list = loose();
    if (list.some(x => lsim(x.t, t)) || (arcNow()?.guns || []).some(x => lsim(x.t, t))) return null;
    const m = M();
    const x = { id: `L${++m.seq}`, t, pay, mes: Number.isInteger(g?.mes) ? g.mes : null, fired: null, off: false, src: g?.src || 'scan', at: Date.now() };
    list.push(x);
    A.saveMeta();
    return x;
}
const looseLive = () => loose().filter(x => x && x.fired == null && !x.off);
export function arcLooseLine(type) {
    if (!A?.hasChat?.() || type === 'quiet' || type === 'impersonate') return '';
    const live = looseLive();
    if (!live.length) return '';
    return `[Висят с прошлого — ружья из истории, ещё не выстрелили: ${live.slice(-4).reverse().map(x => `«${x.t}»${x.pay ? ` → ${x.pay}` : ''}`).join('; ')}. Не все сразу и не насильно: подтягивай, когда сцена сама к этому подводит.]`;
}
function looseHtml() {
    const list = loose();
    if (!list.length) return '';
    const live = looseLive(), shot = list.filter(x => x && x.fired != null);
    return `<div class="lf-arc-lz">
        <div class="lf-pu-sub">Ружья из истории${live.length ? ` · ${live.length}` : ''}</div>
        ${live.map(x => `<div class="lf-arc-gun"><div><b>${esc(x.t)}</b>${x.pay ? `<small>→ ${esc(x.pay)}</small>` : ''}${x.mes != null ? `<small class="st">заложено в #${x.mes}</small>` : ''}</div>
            <button class="lf-chip" data-act="arc-lz-fire" data-id="${x.id}">💥 выстрелило</button><button class="lf-iconbtn sm" data-act="arc-lz-off" data-id="${x.id}" title="не ружьё">${A.icon('x')}</button></div>`).join('')}
        ${shot.length ? `<details class="lf-more"><summary>Выстрелило · ${shot.length}</summary>${shot.map(x => `<div class="lf-hint">💥 ${esc(x.t)}${x.fired >= 0 ? ` · #${x.fired}` : ''}</div>`).join('')}</details>` : ''}
    </div>`;
}
export function arcPrompt(type) { return [arcPromptMain(type), arcLooseLine(type)].filter(Boolean).join('\n'); }
export function arcSceneHtml() { return `${arcSceneMain()}${A?.hasChat?.() ? looseHtml() : ''}`; }

/** 0.88: спрятанная сюжетка — видно, сколько пройдено и что уже было; что впереди — «???». */
function hiddenHtml(a, c) {
    const d = doneCount(c);
    const nb = nextBeat(c);
    const shot = c.guns.filter(g => g.fired != null).length;
    return `${A.sec('Сюжетка', `${d} из ${c.beats.length}`)}
    <section class="lf-arc lf-arc-hid">
        <header><b>🙈 Сюрприз</b><small>Life выбрала линию сама — что впереди, не видно</small></header>
        <div class="lf-arc-bar">${c.beats.map((b) => `<span class="lf-arc-dot${b.done != null ? ' done' : b === nb ? ' next' : ''}"><i></i></span>`).join('<span class="lf-arc-line"></span>')}</div>
        <ol class="lf-arc-beats">${c.beats.map((b, n) => `<li class="${b.done != null ? 'done' : b === nb ? 'next' : ''}"><span>${b.done != null ? `${esc(b.t)} <i>#${b.done}</i>` : `бит ${n + 1} · ???`}</span></li>`).join('')}</ol>
        ${c.guns.length ? `<div class="lf-hint">🔫 ружей: ${c.guns.length}${shot ? `, выстрелило ${shot}` : ''} — где и когда, тоже сюрприз</div>` : ''}
        <div class="lf-actions tight"><button class="lf-btn" data-act="arc-peek">👁 Подсмотреть</button><button class="lf-btn ghost" data-act="arc-reveal">Раскрыть насовсем</button><button class="lf-btn ghost" data-act="arc-close">${A.icon('x')} Закрыть</button></div>
    </section>`;
}

function editSheet() {
    const c = M().cur;
    A.openSheet(`${A.icon('flag')} ${c ? 'Сюжетка' : 'Новая сюжетка'}`, `
        <div class="lf-field"><label>О чём</label><input type="text" data-in="arc-title" value="${esc(c?.title || '')}" placeholder="Свадьба 24.12; Вальден выходит на связь…"></div>
        ${c ? `<div class="lf-field"><label>Биты — по одному на строку</label><textarea data-in="arc-beats" rows="6">${esc(c.beats.map(b => b.t).join('\n'))}</textarea></div>
        <button class="lf-btn primary full" data-act="arc-save">${A.icon('check')} Сохранить</button>`
        : `<button class="lf-btn primary full" data-act="arc-plan">${A.icon('sparkles')} Летописец разложит на биты и ружья</button>
        <div class="lf-field"><label>Или свои биты — по одному на строку</label><textarea data-in="arc-beats" rows="5" placeholder="Тони узнаёт о свадьбе от Пеппер&#10;…"></textarea></div>
        <button class="lf-btn full" data-act="arc-save">${A.icon('check')} Свои биты</button>`}`);
}

export async function arcClick(act, el) {
    if (!act.startsWith('arc-')) return false;
    const a = M();
    const c = a.cur;
    const done = () => { A.saveMeta(); A.updatePrompt(); A.render(); return true; };
    switch (act) {
        case 'arc-new': case 'arc-edit': editSheet(); return true;
        case 'arc-plan': {
            const box = el.closest('.lf-sheet') || document;
            const title = box.querySelector('[data-in="arc-title"]')?.value?.trim();
            if (!title) { A.toast('warning', 'Напиши, о чём сюжетка', '✦ Сюжетка'); return true; }
            await A.withBusy(el, async () => { await planArc(title); }, 'Раскладываю…');
            A.closeSheet();
            return done();
        }
        case 'arc-save': {
            const box = el.closest('.lf-sheet') || document;
            const title = box.querySelector('[data-in="arc-title"]')?.value?.trim() || c?.title || 'Сюжетка';
            const lines = (box.querySelector('[data-in="arc-beats"]')?.value || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 6);
            if (!lines.length) { A.toast('warning', 'Нужен хотя бы один бит', '✦ Сюжетка'); return true; }
            if (c) {
                c.title = title.slice(0, 80);
                c.beats = lines.map(t => c.beats.find(b => b.t === t) || { t: t.slice(0, 160), done: null });
                for (const g of c.guns) g.beat = Math.min(g.beat, c.beats.length);
            } else { a.cur = mkArc({ beats: lines, guns: [] }, title, 'me'); a.next = []; }
            A.closeSheet();
            return done();
        }
        case 'arc-pick': {
            const x = a.next[Number(el.dataset.n)];
            if (!x) return true;
            await A.withBusy(el, async () => { await planArc(`${x.title}: ${x.why}`); a.cur.title = x.title; }, 'Раскладываю…');
            return done();
        }
        case 'arc-ideas': await A.withBusy(el, async () => { await suggestNext(); }, 'Думаю…'); return done();
        case 'arc-blind': a.blind = !a.blind; A.toast('info', a.blind ? 'Следующие сюжетки Life выберет сама и спрячет биты' : 'Следующие — снова на выбор', '🙈 Сюжетка', { timeOut: 2500 }); return done();
        case 'arc-surprise': {
            if (c) return true;
            await A.withBusy(el, async () => { try { await suggestNext(true); } catch (e) { A.toast('warning', esc(String(e?.message || e)), '🙈 Сюжетка'); } }, 'Выбираю…');
            return done();
        }
        case 'arc-lz-fire': { const x = loose().find(g => g.id === el.dataset.id); if (x) { x.fired = A.lastAiIndex?.() ?? -1; A.saveMeta(); A.updatePrompt(); } A.render(); return true; }
        case 'arc-lz-off': { const x = loose().find(g => g.id === el.dataset.id); if (x) { x.off = true; A.saveMeta(); A.updatePrompt(); } A.render(); return true; }
        case 'arc-peek': if (c) { if (peek.has(c.id)) peek.delete(c.id); else peek.add(c.id); } A.render(); return true;
        case 'arc-reveal': if (c) { delete c.hid; peek.delete(c.id); } return done();
        case 'arc-beat': {
            if (!c) return true;
            const n = Number(el.dataset.n);
            const b = c.beats[n];
            if (!b) return true;
            if (b.done != null) { for (let k = n; k < c.beats.length; k++) { c.beats[k].done = null; delete c.beats[k].auto; } }
            else for (let k = 0; k <= n; k++) if (c.beats[k].done == null) c.beats[k].done = A.lastAiIndex();
            if (!nextBeat(c)) { A.toast('success', `«${esc(c.title)}» — все биты пройдены.`, '✦ Сюжетка закрыта', { timeOut: 4000 }); closeArc(true); }
            return done();
        }
        case 'arc-gun': {
            const g = c?.guns.find(x => x.id === Number(el.dataset.id));
            if (!g) return true;
            for (const x of c.guns) if (x !== g) x.arm = '';
            g.arm = g.planted == null ? (g.arm === 'plant' ? '' : 'plant') : (g.arm === 'fire' ? '' : 'fire');
            if (g.arm) A.toast('info', g.arm === 'plant' ? 'Заложится в следующем ответе' : 'Выстрелит в следующем ответе', '🔫 Ружьё', { timeOut: 1800 });
            return done();
        }
        case 'arc-gun-due': {
            const g = c?.guns.find(x => x.id === Number(el.dataset.id));
            if (!g) return true;
            A.openSheet('🔫 Срок ружья', `<div class="lf-hint">«${esc(g.t)}» → «${esc(g.pay)}». Срок вышел — ружьё выстрелит при первой возможности, а нить попросит развязки.</div>
                <div class="lf-field"><label>Срок (дата истории)</label><input type="date" data-in="gun-due" value="${esc(g.due || '')}"></div>
                <div class="lf-field"><label>Вес нити</label><select data-in="gun-size"><option value="">—</option>${Object.entries(SIZE).map(([k, l]) => `<option value="${k}"${g.size === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
                <button class="lf-btn primary full" data-act="arc-gun-due-save" data-id="${g.id}">${A.icon('check')} Сохранить</button>`);
            return true;
        }
        case 'arc-beat-due': {
            const b = c?.beats[Number(el.dataset.n)];
            if (!b) return true;
            A.openSheet('▸ Плановая дата бита', `<div class="lf-hint">«${esc(b.t)}». К этой дате истории бит по плану должен случиться: модель знает срок, бит виден в Календаре. Пусто — без срока.</div>
                <div class="lf-field"><label>Когда (дата истории)</label><input type="date" data-in="beat-due" value="${esc(b.due || '')}"></div>
                <button class="lf-btn primary full" data-act="arc-beat-due-save" data-n="${el.dataset.n}">${A.icon('check')} Сохранить</button>`);
            return true;
        }
        case 'arc-beat-due-save': {
            const b = c?.beats[Number(el.dataset.n)];
            if (!b) return true;
            const due = String((el.closest('.lf-sheet') || document).querySelector('[data-in="beat-due"]')?.value || '');
            b.due = /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : '';
            A.closeSheet();
            return done();
        }
        case 'arc-gun-due-save': {
            const g = c?.guns.find(x => x.id === Number(el.dataset.id));
            if (!g) return true;
            const box = el.closest('.lf-sheet') || document;
            const due = String(box.querySelector('[data-in="gun-due"]')?.value || '');
            const size = String(box.querySelector('[data-in="gun-size"]')?.value || '');
            g.due = /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : '';
            g.size = SIZE[size] ? size : '';
            A.closeSheet();
            return done();
        }
        case 'arc-gun-add': {
            A.openSheet('🔫 Чеховское ружьё', `
                <div class="lf-field"><label>Что заложить (мимоходом)</label><input type="text" data-in="gun-t" placeholder="у Баки на кухне чужая зажигалка"></div>
                <div class="lf-field"><label>Как выстрелит потом</label><input type="text" data-in="gun-p" placeholder="зажигалка — Земо, он был в квартире"></div>
                <div class="lf-field"><label>К какому биту</label><select data-in="gun-b">${(c?.beats || []).map((b, n) => `<option value="${n + 1}"${n === (c.beats.length - 1) ? ' selected' : ''}>${n + 1}. ${esc(A.cut(b.t, 50))}</option>`).join('')}</select></div>
                <div class="lf-field"><label>Срок (дата истории, можно пусто)</label><input type="date" data-in="gun-due"></div>
                <div class="lf-field"><label>Вес нити</label><select data-in="gun-size"><option value="">—</option>${Object.entries(SIZE).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
                <button class="lf-btn primary full" data-act="arc-gun-save">${A.icon('check')} Добавить</button>`);
            return true;
        }
        case 'arc-gun-save': {
            if (!c) return true;
            const box = el.closest('.lf-sheet') || document;
            const t = box.querySelector('[data-in="gun-t"]')?.value?.trim();
            const pay = box.querySelector('[data-in="gun-p"]')?.value?.trim();
            if (!t || !pay) { A.toast('warning', 'Нужны оба поля', '🔫 Ружьё'); return true; }
            const due = String(box.querySelector('[data-in="gun-due"]')?.value || '');
            const size = String(box.querySelector('[data-in="gun-size"]')?.value || '');
            c.guns.push({ id: ++a.seq, t: t.slice(0, 140), pay: pay.slice(0, 140), beat: Number(box.querySelector('[data-in="gun-b"]')?.value) || c.beats.length, planted: null, fired: null, arm: '', due: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : '', size: SIZE[size] ? size : '' });
            A.closeSheet();
            return done();
        }
        case 'arc-close': closeArc(true); A.toast('info', 'Летописец придумает, что дальше', '✦ Сюжетка', { timeOut: 2500 }); return done();
        case 'arc-poster': {
            if (!c) return true;
            await A.withBusy(el, async () => {
                c.poster = await drawPoster(c);
                A.saveMeta();
                A.render();
            }, 'Рисую постер…');
            return true;
        }
    }
    return false;
}

/** Постер сюжетки — как афиша фильма: живёт только в Сцене, в чат не встаёт. */
async function drawPoster(c) {
    let here = [];
    try { here = (A.worldState().scene?.characters_present || []).map(A.canonName); } catch { /* */ }
    const names = (here.length ? here : A.groupMembers().map(A.canonName)).slice(0, 2);
    const refs = [];
    const got = [];
    for (const n of names) { try { const r = await A.faceRef?.(n, 640); if (r) { refs.push(r); got.push(n); } } catch { /* */ } }
    const beats = c.beats.map(b => b.t).slice(0, 5).join('; ');
    const prompt = `Cinematic movie poster for a story arc: ${c.title}. What the story is about: ${beats}.
${got.length ? `The people on the poster, in order of the reference images: ${got.join(', ')} — keep their faces, hair and marks exactly as in the references.\n` : ''}Dramatic film-poster composition and lighting, strong mood, one striking image. Style: ${A.style ? A.style() : 'cinematic'}. No text, no letters, no title, no credits, no watermark.`;
    return A.drawPicture(prompt, { aspect: '4:5', max: 1400, refs, prefix: 'life_poster', who: got });
}
