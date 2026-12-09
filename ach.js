// Ачивки (1.1) — как в Steam. Летописец замечает в ответе момент, который «просится» в ачивку: веху сюжета, подвиг,
// нелепость, милоту, жар, мрак, тайну — и даёт ему остроумное название, эмодзи и ступень: бронза, серебро, золото.
// Одна на пост. Ачивка привязана к варианту ответа: свайпнешь — спрячется, вернёшься к варианту — вернётся и она;
// правка текста её не трогает. Под постом — плашка, сверху — всплывашка со звоном, в Истории → Витрина — полка
// медалей и «Собрать за всю историю». Модель ачивок не видит: это только для тебя. Ничего не стирается само —
// «Снять» прячет ачивку в «Снятые», оттуда её можно вернуть.
// По мотивам «Внутреннего мира» (sloppyvrush/SillyTavern-InnerWorld, блок «Достижения») — по устройству, код свой.

import { str, arr } from './hudkit.js';

let A = null;
export function initAch(api) { A = api; unlockSound(); }
const esc = (v) => A.esc(v);
let rev = 0;   // любая перемена в списке — плашки под постами пересчитываются сразу

export const TIERS = { bronze: 'Бронза', silver: 'Серебро', gold: 'Золото' };
export const KINDS = {
    story: ['Сюжет', '📖'], feat: ['Подвиг', '⚔️'], funny: ['Нелепость', '😂'], cute: ['Милота', '🥹'],
    hot: ['Жар', '🔥'], dark: ['Мрак', '🖤'], secret: ['Тайна', '🗝️'],
};
export const RATES = {
    1: ['почти никогда', 'Очень редко: только эпохальное, что переворачивает историю (признание в любви, свадьба, смерть, предательство, раскрытие главной тайны, решающая победа). Почти всегда null.'],
    2: ['редко', 'Редко: только настоящие вехи сюжета и подвиги. Чаще всего null.'],
    3: ['иногда', 'Иногда: веха, подвиг или по-настоящему смешной, трогательный, горячий момент. Обычный пост — null.'],
    4: ['охотно', 'Охотно: любой заметный, смешной, трогательный или горячий момент может стать ачивкой.'],
    5: ['часто', 'Часто: почти каждый живой момент — ачивка, только без повторов.'],
};
/** Сколько ачивок брать с куска истории при сборе по всему чату — по частоте. */
const PER_CHUNK = { 1: 1, 2: 2, 3: 3, 4: 5, 5: 7 };

function cfg() {
    const s = A.settings();
    if (!s.ach || typeof s.ach !== 'object') s.ach = {};
    const c = s.ach;
    if (c.on === undefined) c.on = true;
    if (![1, 2, 3, 4, 5].includes(c.rate)) c.rate = 3;
    if (c.chip === undefined) c.chip = true;     // плашка под постом
    if (c.pop === undefined) c.pop = true;       // всплывашка сверху
    if (c.sound === undefined) c.sound = true;   // звон (на айфоне — после первого тапа по экрану)
    return c;
}
const on = () => cfg().on !== false;

function M() {
    const cm = A.chatMeta();
    if (!cm.ach || typeof cm.ach !== 'object') cm.ach = {};
    if (!Array.isArray(cm.ach.list)) cm.ach.list = [];
    return cm.ach;
}

/** Опознавательный знак варианта ответа: дата этого свайпа и его номер (правка текста его не меняет). */
export function sidOf(m) {
    if (!m) return '';
    const sw = Number(m.swipe_id ?? 0) || 0;
    const sd = (Array.isArray(m.swipe_info) && m.swipe_info[sw]?.send_date) || m.send_date || '';
    return sd ? `${sd}#${sw}` : `h:${A.hash(m.mes || '')}`;
}

/** Живая ли ачивка: её вариант ответа сейчас выбран. Пост сдвинулся (удалили что-то выше) — найду его рядом. */
function alive(a) {
    if (!a || a.mes == null || a.mes < 0 || !a.sid) return true;
    const chat = A.chatArr();
    if (sidOf(chat[a.mes]) === a.sid) return true;
    for (let d = 1; d <= 12; d++) {
        for (const k of [a.mes - d, a.mes + d]) if (k >= 0 && k < chat.length && sidOf(chat[k]) === a.sid) { a.mes = k; return true; }
    }
    return false;
}

/** Ачивки этого чата: живые (снятые — только с all). */
export function achList({ all = false } = {}) {
    if (!A?.hasChat?.()) return [];
    return M().list.filter(a => alive(a) && (all || !a.off));
}
export const achCount = () => { try { return on() ? achList().length : 0; } catch { return 0; } };
const byId = (id) => M().list.find(a => a.id === id) || null;

const firstEmoji = (t) => {
    const s = str(t, 24);
    if (!s) return '';
    try { if (typeof Intl !== 'undefined' && Intl.Segmenter) { for (const { segment } of new Intl.Segmenter('ru', { granularity: 'grapheme' }).segment(s)) return segment; } } catch { /* */ }
    return [...s].slice(0, 2).join('');
};

/** Ответ модели → запись ачивки или null. */
export function normRec(r) {
    if (!r || typeof r !== 'object') return null;
    const title = str(r.title, 70).replace(/^[«"'“]+|[»"'”]+$/g, '').trim();
    if (!title) return null;
    const kind = KINDS[r.kind] ? r.kind : 'story';
    const tier = TIERS[r.tier] ? r.tier : 'bronze';
    const emoji = firstEmoji(r.emoji) || KINDS[kind][1];
    const who = arr(r.who).map(x => A.canonName(str(x, 60)) || str(x, 60)).filter(Boolean).slice(0, 4);
    return { title, desc: str(r.desc, 200), emoji, kind, tier, who };
}

/** Почти то же название: «Мастер неловких пауз» ≈ «Мастер неловкой паузы». Одно общее слово — ещё не повтор. */
export function nearSame(a, b) {
    if (A.norm(a) === A.norm(b)) return true;
    const stems = (t) => new Set(A.norm(t).replace(/[^a-zа-я0-9 ]/gi, ' ').split(' ').filter(w => w.length >= 4).map(w => w.slice(0, 4)));
    const x = stems(a), y = stems(b);
    if (!x.size || !y.size) return false;
    let n = 0;
    for (const w of y) if (x.has(w)) n++;
    if (x.size === 1 && y.size === 1) return n === 1;
    return n >= 2 && n / Math.min(x.size, y.size) >= 0.75;
}

/** Уже есть такая (то же или почти то же название)? */
function dup(title) {
    return achList({ all: true }).some(a => nearSame(a.title, title));
}

function add(rec, extra) {
    const a = { id: `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, ...rec, at: Date.now(), ...extra };
    if (!a.date) a.date = str(A.worldState?.()?.timestamp?.story_date, 40);
    const s = M();
    s.list.push(a);
    // не стирать живое: при переполнении уходят сначала мёртвые (их вариант удалён или свайпнут), потом снятые
    if (s.list.length > 600) {
        const dead = s.list.filter(x => !alive(x));
        const drop = new Set((dead.length ? dead : s.list.filter(x => x.off)).slice(0, s.list.length - 600).map(x => x.id));
        s.list = s.list.filter(x => !drop.has(x.id));
    }
    return a;
}

// ───────────── Летописец ─────────────

export function achRule() {
    const rate = cfg().rate;
    return `
ach — ачивка, как в Steam, если сам момент ЭТОГО поста «просится» в неё (иначе null). ${RATES[rate][1]} Поводы: веха сюжета (первая встреча, первый поцелуй, признание, свадьба, раскрытая тайна, перелом); подвиг (спас, рискнул, выиграл безнадёжное, дерзкий план удался); нелепость (смешной провал, неловкость, комичное совпадение); милота (забота, трогательный жест); жар (страсть, флирт на грани); мрак (предательство, потеря, жестокий выбор); тайна (кто-то узнал то, что от него прятали). Обычный разговор, мелкий шаг или повтор того, что уже было, — не повод. Формат: {"title":"название как у ачивок в Steam: коротко, остроумно, с характером — ирония, отсылка, игра слов («Чай, а не яд», «Мастер неловких пауз», «Не в этот раз, смерть», «Держи дистанцию… не вышло»), не скучный пересказ","desc":"что случилось, одной живой фразой — как подпись к ачивке","emoji":"один эмодзи по смыслу момента","kind":"story|feat|funny|cute|hot|dark|secret","tier":"bronze|silver|gold","who":["кто её заслужил — имена"]}. tier: bronze — обычное, silver — заметное, gold — редкое, меняет историю.`;
}

export function achChron() {
    if (!A?.hasChat?.() || !on()) return null;
    const have = achList({ all: true }).slice(-40).map(a => a.title);
    return { key: '"ach": null', rule: achRule(), tokens: 90, input: have.length ? `Ачивки, что уже есть (не повторяй и не перефразируй): ${have.join('; ')}` : '' };
}

export function achAfterPost(i, j, m) {
    if (!on()) return;
    const msg = m || A.chatArr()[i];
    if (!msg || msg.is_system) return;
    const s = M();
    const sid = sidOf(msg);
    // тот же вариант читали заново («перечитать») — его прошлая ачивка уступает новой; правленную руками не трогаю
    const before = s.list.length;
    s.list = s.list.filter(a => !(a.src === 'post' && a.mes === i && a.sid === sid && !a.hand));
    let changed = s.list.length !== before;
    const kept = s.list.some(a => a.mes === i && a.sid === sid && a.hand && !a.off);
    const r = kept ? null : normRec(j?.ach);
    if (r && !dup(r.title)) {
        const a = add(r, { mes: i, sid, src: 'post' });
        changed = true;
        pop(a);
    }
    if (changed) { A.saveMeta(); rev++; A.paintSoon?.(); }
}

/** Ачивка от соседнего модуля (мечта сбылась и т. п.): привязана к посту i. */
export function achAward(rec, i, src = 'life') {
    try {
        if (!on()) return null;
        const r = normRec(rec);
        if (!r || dup(r.title)) return null;
        const m = A.chatArr()[i];
        const a = add(r, m ? { mes: i, sid: sidOf(m), src } : { mes: -1, sid: '', src });
        A.saveMeta(); rev++;
        A.paintSoon?.();
        pop(a);
        return a;
    } catch (e) { console.warn('[Life] ачивки', e); return null; }
}

// ───────────── вид ─────────────

export function medal(a, size = 'md') {
    return `<span class="lf-medal t-${esc(a.tier)} s-${size}"><i>${esc(a.emoji || KINDS[a.kind]?.[1] || '🏆')}</i></span>`;
}

const whoHtml = (a) => (a.who?.length ? `<div class="lf-ach-who">${a.who.map(n => `${A.ava(n, 'xs')}<span>${esc(A.shortName(n))}</span>`).join('')}</div>` : '');

function cardHtml(a, where) {
    const k = KINDS[a.kind] || KINDS.story;
    const secret = a.kind === 'secret' && a.desc;
    const post = a.mes >= 0 ? `#${a.mes}` : '';
    const meta = [a.date, post].filter(Boolean).join(' · ');
    const hub = where === 'hub';
    return `<div class="lf-ach-hero t-${esc(a.tier)}">${medal(a, 'xl')}<small>${esc(TIERS[a.tier])} · ${k[1]} ${esc(k[0])}</small><h3>${esc(a.title)}</h3>
        ${a.desc ? (secret ? `<p class="lf-blur" data-act="ach-peek">${esc(a.desc)}</p><small class="lf-ach-hint">тапни, чтобы прочитать</small>` : `<p>${esc(a.desc)}</p>`) : ''}
        ${whoHtml(a)}${meta ? `<small class="lf-ach-meta">${esc(meta)}</small>` : ''}</div>
    <div class="lf-actions tight lf-ach-acts">
        ${hub && a.mes >= 0 ? `<button class="lf-btn" data-act="jump" data-mes="${a.mes}">${A.icon('right')} К посту</button>` : ''}
        ${hub ? `<button class="lf-btn" data-act="ach-edit" data-id="${esc(a.id)}">${A.icon('pencil')} Изменить</button>` : `<button class="lf-btn" data-act="ach-all">${A.icon('trophy')} Вся витрина</button>`}
        ${a.off ? `<button class="lf-btn" data-act="ach-on" data-id="${esc(a.id)}">${A.icon('undo')} Вернуть</button>` : `<button class="lf-btn ghost" data-act="ach-off" data-id="${esc(a.id)}">${A.icon('x')} Снять</button>`}
    </div>`;
}

function editHtml(a) {
    const kinds = Object.entries(KINDS).map(([k, [t, e]]) => `<option value="${k}" ${a.kind === k ? 'selected' : ''}>${e} ${esc(t)}</option>`).join('');
    const tiers = Object.entries(TIERS).map(([k, t]) => `<option value="${k}" ${a.tier === k ? 'selected' : ''}>${esc(t)}</option>`).join('');
    return `<div class="lf-form">
        <div class="lf-field"><label>Название</label><input data-in="ach-title" value="${esc(a.title)}" maxlength="70"></div>
        <div class="lf-field"><label>За что</label><textarea data-in="ach-desc" rows="3" maxlength="200">${esc(a.desc || '')}</textarea></div>
        <div class="lf-row2"><div class="lf-field"><label>Значок</label><input data-in="ach-emoji" value="${esc(a.emoji)}" maxlength="8"></div>
        <div class="lf-field"><label>Ступень</label><select data-in="ach-tier">${tiers}</select></div></div>
        <div class="lf-field"><label>Что за момент</label><select data-in="ach-kind">${kinds}</select></div>
        <div class="lf-actions"><button class="lf-btn primary" data-act="ach-save" data-id="${esc(a.id)}">${A.icon('check')} Сохранить</button></div>
    </div>`;
}

const ui = { f: '', busy: false, prog: '', last: '' };

/** История → Витрина → Ачивки. */
export function achHtml() {
    const c = cfg();
    const head = `<div class="lf-pagehead"><h1>Ачивки</h1><span class="lf-subtitle">${A.icon('trophy')} Сами по ходу истории — как в Steam. Модель их не видит</span></div>`;
    if (!c.on) return `${head}<div class="lf-empty small">Ачивки выключены.</div><div class="lf-chips wrap"><button class="lf-chip" data-act="ach-tog" data-k="on">${A.icon('power')} Включить</button></div>`;
    const all = achList({ all: true });
    const list = all.filter(a => !a.off);
    const n = { gold: 0, silver: 0, bronze: 0 };
    for (const a of list) n[a.tier] = (n[a.tier] || 0) + 1;
    const f = ui.f;
    const shown = list.filter(a => !f || a.tier === f || a.kind === f).slice().reverse();
    const off = all.filter(a => a.off);
    const fchip = (k, label) => `<button class="lf-chip${f === k ? ' on' : ''}" data-act="ach-f" data-v="${k}">${label}</button>`;
    const kindsHere = Object.keys(KINDS).filter(k => list.some(a => a.kind === k));
    const tile = (a) => `<button class="lf-ach-tile t-${esc(a.tier)}" data-act="ach-open" data-id="${esc(a.id)}">${medal(a, 'lg')}<b>${esc(a.title)}</b><small>${esc(a.date || (a.mes >= 0 ? `#${a.mes}` : ''))}</small></button>`;
    return `${head}
    <section class="lf-ach-top">
        <div class="lf-ach-total"><b>${list.length}</b><small>${A.plural(list.length, 'ачивка', 'ачивки', 'ачивок')}</small></div>
        <div class="lf-ach-tiers">${['gold', 'silver', 'bronze'].map(t => `<span class="t-${t}">${medal({ tier: t, emoji: t === 'gold' ? '🥇' : t === 'silver' ? '🥈' : '🥉' }, 'sm')}<b>${n[t]}</b><small>${TIERS[t]}</small></span>`).join('')}</div>
    </section>
    ${list.length ? `<div class="lf-chips lf-ach-f">${fchip('', 'Все')}${fchip('gold', '🥇')}${fchip('silver', '🥈')}${fchip('bronze', '🥉')}${kindsHere.map(k => fchip(k, `${KINDS[k][1]} ${KINDS[k][0]}`)).join('')}</div>` : ''}
    ${shown.length ? `<div class="lf-ach-grid">${shown.map(tile).join('')}</div>` : `<div class="lf-empty small">${list.length ? 'С таким фильтром пусто.' : 'Пока ни одной. Летописец выдаст первую, когда момент «попросится» — или собери по всей истории.'}</div>`}
    <button class="lf-btn full" data-act="ach-scan"${ui.busy ? ' disabled' : ''}>${A.icon('search')} ${ui.busy ? esc(ui.prog || 'Читаю историю…') : 'Собрать за всю историю'}</button>
    ${ui.last ? `<div class="lf-hint">${esc(ui.last)}</div>` : ''}
    ${A.sec('Как часто', RATES[c.rate][0])}
    <div class="lf-chips wrap">${Object.entries(RATES).map(([k, [t]]) => `<button class="lf-chip${c.rate === +k ? ' on' : ''}" data-act="ach-rate" data-v="${k}">${esc(t)}</button>`).join('')}</div>
    <div class="lf-chips wrap">
        <button class="lf-chip${c.pop ? ' on' : ''}" data-act="ach-tog" data-k="pop">всплывашка</button>
        <button class="lf-chip${c.sound ? ' on' : ''}" data-act="ach-tog" data-k="sound">звон</button>
        <button class="lf-chip${c.chip ? ' on' : ''}" data-act="ach-tog" data-k="chip">плашка под постом</button>
    </div>
    <div class="lf-hint">Одна ачивка на пост. Свайп прячет ачивку этого варианта, вернёшься к нему — вернётся. Звон на айфоне заработает после первого тапа по экрану.</div>
    ${off.length ? `<details class="lf-nv-day lf-ach-offs"><summary>${A.icon('undo')}<span><b>Снятые</b><small>${off.length}</small></span>${A.icon('chevD', 'dim')}</summary>
        <div class="lf-ach-grid dim">${off.slice().reverse().map(tile).join('')}</div></details>` : ''}`;
}

// ───────────── под постом ─────────────

/** Живые ачивки для плашек: один расчёт на проход по постам, а не на каждый пост. */
let live = { t: 0, key: '', list: [] };
function liveList() {
    const chat = A.chatArr();
    const key = `${rev}:${chat.length}:${M().list.length}:${sidOf(chat[chat.length - 1])}`;
    if (key === live.key && Date.now() - live.t < 400) return live.list;
    live = { t: Date.now(), key, list: achList() };
    return live.list;
}

export function paintAch(el, id) {
    const c = on() ? cfg() : null;
    const list = c?.chip ? liveList().filter(a => a.mes === id) : [];
    const mount = (html) => {
        const old = el.querySelector(':scope .lf-achc');
        if (!html) { old?.remove(); return; }
        const sig = A.hash(html);
        if (old && old.dataset.sig === sig) return;
        const tmp = document.createElement('div');
        tmp.innerHTML = html;
        const node = tmp.firstElementChild;
        node.dataset.sig = sig;
        if (old) old.replaceWith(node); else (el.querySelector('.mes_block') || el).append(node);
    };
    mount(list.length ? `<div class="lf-achc lf-own">${list.map(a => `<button class="lf-achc-b t-${esc(a.tier)}" data-act="ach-card" data-id="${esc(a.id)}"><i>${esc(a.emoji)}</i><span><small>Ачивка · ${esc(TIERS[a.tier])}</small><b>${esc(a.title)}</b></span></button>`).join('')}</div>` : '');
}

// ───────────── окно в чате (вне хаба) ─────────────

function dlg() {
    let d = document.getElementById('lf-achdlg');
    if (d) return d;
    d = document.createElement('dialog');
    d.id = 'lf-achdlg';
    d.className = 'lf-mdlg lf-achdlg';
    d.addEventListener('click', (ev) => {
        if (ev.target === d) { closeDlg(); return; }
        const b = ev.target.closest('[data-act]');
        if (b) { ev.preventDefault(); achClick(b.dataset.act, b); }
    });
    d.addEventListener('cancel', (ev) => { ev.preventDefault(); closeDlg(); });
    document.body.append(d);
    return d;
}
function closeDlg() {
    const d = document.getElementById('lf-achdlg');
    if (!d?.open) return;
    d.classList.remove('in');
    setTimeout(() => { try { d.close(); } catch { d.removeAttribute('open'); } }, 180);
}

/** Карточка ачивки: в хабе — листом, в чате — окном снизу. */
export function openCard(id) {
    const a = byId(id);
    if (!a) return;
    if (A.ui?.open) { A.openSheet(`${A.icon('trophy')} Ачивка`, cardHtml(a, 'hub')); return; }
    const d = dlg();
    d.innerHTML = `<div class="lf-ma lf-ach-card"><div class="lf-ma-grab"></div>${cardHtml(a, 'dlg')}</div>`;
    try { if (!d.open) d.showModal(); } catch { d.setAttribute('open', ''); }
    requestAnimationFrame(() => d.classList.add('in'));
}

// ───────────── всплывашка и звон ─────────────

const popQ = [];
let popBusy = false;
function pop(a) {
    if (!cfg().pop || typeof document === 'undefined' || !document.body?.append) return;
    popQ.push(a);
    if (!popBusy) nextPop();
}
function nextPop() {
    const a = popQ.shift();
    if (!a) { popBusy = false; return; }
    popBusy = true;
    const el = document.createElement('div');
    el.className = `lf-achpop t-${a.tier}`;
    el.setAttribute('role', 'button');
    el.innerHTML = `${medal(a, 'md')}<span class="lf-achpop-t"><small>🏆 Достижение получено · ${esc(TIERS[a.tier])}</small><b>${esc(a.title)}</b>${a.desc && a.kind !== 'secret' ? `<em>${esc(a.desc)}</em>` : ''}</span>`;
    let gone = false;
    const hide = () => {
        if (gone) return;
        gone = true;
        el.classList.remove('in');
        el.classList.add('out');
        setTimeout(() => { el.remove(); nextPop(); }, 380);
    };
    el.addEventListener('click', () => { hide(); openCard(a.id); });
    document.body.append(el);
    requestAnimationFrame(() => el.classList.add('in'));
    if (cfg().sound) chime(a.tier);
    setTimeout(hide, a.tier === 'gold' ? 7000 : 5600);
}

let actx = null;
function unlockSound() {
    if (unlockSound.done || typeof document === 'undefined' || !document.addEventListener) return;
    unlockSound.done = true;
    const go = () => {
        try {
            const C = globalThis.AudioContext || globalThis.webkitAudioContext;
            if (C) { actx = actx || new C(); if (actx.state === 'suspended') actx.resume(); }
        } catch { /* */ }
        document.removeEventListener('pointerdown', go, true);
    };
    document.addEventListener('pointerdown', go, true);
}
function chime(tier) {
    try {
        if (!actx || actx.state !== 'running') return;
        const notes = tier === 'gold' ? [659.25, 830.61, 987.77, 1318.51] : tier === 'silver' ? [659.25, 987.77] : [587.33, 880];
        const t0 = actx.currentTime + 0.02;
        notes.forEach((f, k) => {
            const o = actx.createOscillator();
            const g = actx.createGain();
            o.type = 'triangle';
            o.frequency.value = f;
            const t = t0 + k * 0.09;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.16, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
            o.connect(g).connect(actx.destination);
            o.start(t);
            o.stop(t + 0.65);
        });
    } catch { /* */ }
}

// ───────────── собрать за всю историю ─────────────

/** Хроника: события Horae по постам; мало — сами посты (коротко). */
function chronicle() {
    const rows = [];
    for (const e of A.horaeEvents?.() || []) if (e?.event?.summary) rows.push({ i: e.messageIndex, d: str(e.timestamp?.story_date, 40), t: `${e.timestamp?.story_date ? `${e.timestamp.story_date}: ` : ''}${e.event.summary}` });
    if (rows.length < 20) {
        const chat = A.chatArr();
        for (let i = 0; i < chat.length; i++) {
            const m = chat[i];
            if ((A.isPost ? A.isPost(m) : m && !m.is_system) && String(m.mes || '').length > 40) rows.push({ i, d: '', t: `${m.name}: ${A.cut(A.plainText(m.mes), 420)}` });
        }
    }
    return rows.sort((a, b) => a.i - b.i);
}

export const SCAN_SYS = `Ты внимательный читатель длинной ролевой истории (русский) и выдаёшь ей ачивки, как в Steam. Тебе дают хронику по номерам постов.
Найди в ЭТОМ куске моменты, которые «просятся» в ачивку: вехи сюжета (первая встреча, первый поцелуй, признание, свадьба, раскрытая тайна, перелом), подвиги, нелепости, милые и горячие моменты, мрак, тайны. Обычные дела и разговоры — нет. Не выдумывай: только то, что есть в хронике.
Название — как у ачивок в Steam: коротко, остроумно, с характером (ирония, отсылка, игра слов), не пересказ. desc — что случилось, одной живой фразой.
Ответь только JSON: {"ach":[{"mes":номер_поста,"title":"","desc":"","emoji":"один эмодзи","kind":"story|feat|funny|cute|hot|dark|secret","tier":"bronze|silver|gold","who":["имена"]}]}. tier: bronze — обычное, silver — заметное, gold — редкое, меняет историю.`;

async function scan(el) {
    const rows = chronicle();
    if (!rows.length) throw new Error('в истории пока нечего читать');
    const parts = [];
    let cur = [], size = 0;
    for (const r of rows) {
        const line = `#${r.i} ${r.t}`;
        if (size + line.length > 9000 && cur.length) { parts.push(cur); cur = []; size = 0; }
        cur.push({ ...r, line }); size += line.length + 1;
    }
    if (cur.length) parts.push(cur);
    if (parts.length > 3 && typeof confirm === 'function' && !confirm(`Прочитать всю историю: ${parts.length} запросов к модели Летописца. Продолжить?`)) return null;
    const cm = A.chatMeta();
    const chat = A.chatArr();
    const max = PER_CHUNK[cfg().rate] || 3;
    let n = 0;
    for (let k = 0; k < parts.length; k++) {
        ui.prog = `Читаю ${k + 1} из ${parts.length}…`;
        if (el) el.textContent = ui.prog;
        const have = achList({ all: true }).slice(-40).map(a => a.title).join('; ');
        const out = await A.askModel([{ role: 'system', content: SCAN_SYS }, { role: 'user', content: `Не больше ${max} на этот кусок — самые яркие.${have ? `\nУже есть (не повторяй и не перефразируй): ${have}` : ''}\n\nХроника:\n${parts[k].map(x => x.line).join('\n')}` }], 1800);
        if (A.chatMeta() !== cm) return null;
        const j = A.extractJson(out);
        let took = 0;
        for (const raw of arr(j?.ach)) {
            if (took >= max) break;
            const i = Number(raw?.mes);
            if (!Number.isInteger(i) || !chat[i] || chat[i].is_system) continue;
            if (achList({ all: true }).some(a => a.mes === i)) continue;   // одна на пост
            const r = normRec(raw);
            if (!r || dup(r.title)) continue;
            const row = parts[k].find(x => x.i === i);
            add(r, { mes: i, sid: sidOf(chat[i]), src: 'scan', date: row?.d || '' });
            n++; took++;
        }
        A.saveMeta(); rev++;
    }
    return n;
}

// ───────────── клики (хаб, плашка в чате, окно) ─────────────

const val = (sel) => document.querySelector(`#lf-app ${sel}`)?.value ?? '';

export async function achClick(act, el) {
    if (!act?.startsWith('ach-')) return false;
    const c = cfg();
    switch (act) {
        case 'ach-card': openCard(el.dataset.id); return true;
        case 'ach-open': openCard(el.dataset.id); return true;
        case 'ach-peek': el.classList.toggle('open'); return true;
        case 'ach-all': closeDlg(); if (A.ui) A.ui.worldTab = 'ach'; A.openHub?.('world'); return true;
        case 'ach-f': ui.f = el.dataset.v || ''; break;
        case 'ach-rate': c.rate = Number(el.dataset.v) || 3; A.saveSettings(); break;
        case 'ach-tog': { const k = el.dataset.k; if (['on', 'pop', 'sound', 'chip'].includes(k)) c[k] = !c[k]; A.saveSettings(); A.paintSoon?.(); break; }
        case 'ach-off':
        case 'ach-on': {
            const a = byId(el.dataset.id);
            if (!a) return true;
            a.off = act === 'ach-off';
            A.saveMeta(); rev++;
            A.paintSoon?.();
            if (document.getElementById('lf-achdlg')?.open) closeDlg();
            else A.closeSheet?.();
            break;
        }
        case 'ach-edit': { const a = byId(el.dataset.id); if (a) A.openSheet(`${A.icon('pencil')} Ачивка`, editHtml(a)); return true; }
        case 'ach-save': {
            const a = byId(el.dataset.id);
            if (!a) return true;
            const r = normRec({ title: val('[data-in="ach-title"]'), desc: val('[data-in="ach-desc"]'), emoji: val('[data-in="ach-emoji"]'), kind: val('[data-in="ach-kind"]'), tier: val('[data-in="ach-tier"]'), who: a.who });
            if (!r) { A.toast('warning', 'Нужно название', '🏆 Ачивки'); return true; }
            Object.assign(a, r, { hand: true });
            A.saveMeta(); rev++;
            A.paintSoon?.();
            A.closeSheet?.();
            break;
        }
        case 'ach-scan': {
            if (ui.busy) return true;
            ui.busy = true; ui.prog = ''; ui.last = '';
            try {
                const n = await scan(el);
                if (n != null) {
                    ui.last = n ? `Нашлось ачивок: ${n}` : 'Нового не нашлось — всё яркое уже на полке';
                    A.toast('info', ui.last, '🏆 Ачивки', { timeOut: 5000 });
                }
            } catch (e) {
                console.warn('[Life] ачивки: сбор', e);
                A.toast('error', esc(String(e?.message || e)), '🏆 Ачивки');
            } finally { ui.busy = false; ui.prog = ''; A.paintSoon?.(); }
            break;
        }
        default: return false;
    }
    A.render();
    return true;
}

// ───────────── «Что записал пост» ─────────────

export function achRecs(i) {
    if (!on()) return [];
    return achList().filter(a => a.mes === i).map(a => ({ id: `ach:${a.id}`, g: 'Ачивки', icon: 'trophy', t: `${a.emoji} ${a.title} — ${TIERS[a.tier]}`, del: () => { a.off = true; rev++; } }));
}

export const _ach = { normRec, dup, nearSame, alive, cfg, M, ui };
