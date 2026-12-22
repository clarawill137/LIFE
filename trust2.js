// Доверие 2.0 (1.6, 15.12.2026) — по мотивам ступеней доверия TavernOS HUD (alewwi), код свой; см. NOTICE-HUD.md.
// Её выбор 15.12: «Возьми все от 1 до 71». Здесь 1–8:
//  1. ступени с названиями («Заклятые враги» → «Родные»): выше открытой ступени доверие не растёт, пока она не нажмёт
//     «Разрешить» или «До ступени…»; свои названия и пороги — в Мир → ⚙;
//  2. темп у каждого: медленно / обычно / быстро; ключевое событие (trustWhy.key у Летописца) — скачок втрое;
//  3. режим всех связей чата: «Слоуберн», «Суровый», «Бурный»; «Холодный старт» — незнакомцы начинают ниже;
//  4. серии и застой: 🔥 — доверие растёт пост за постом, ❄ — давно стоит;
//  5–6. «простить» шрам и «что нужно, чтобы зажило» — в scars.js;
//  7. соперник: его рост отзывается на ней — заметкой модели;
//  8. «Что о тебе думают» — все к ней на одном экране.
// Всё встаёт в сам счёт шкал (index.js → relHooks): прошлое не переписывается — правила действуют с поста, на котором
// их включили в этом чате (since), разрешения — с поста, на котором она их дала.

let A = null;
let H = null;   // { relSeries, dirKey, pairKey, scales }
export function initTrust2(api, host) {
    A = api; H = host;
}
const esc = (v) => A.esc(v);
const str = (v, n = 200) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const arr = (v) => (Array.isArray(v) ? v : []);

export const DEFAULT_STAGES = [
    [0, 'Заклятые враги'], [8, 'Враги'], [18, 'Неприязнь'], [30, 'Недоверие'], [40, 'Холодно'], [48, 'Знакомые'],
    [58, 'Приятели'], [68, 'Тепло'], [78, 'Друзья'], [88, 'Близкие'], [96, 'Родные'],
];
export const PACE = { slow: 3, norm: 8, fast: 15 };
const PACE_RU = { slow: 'медленно', norm: 'обычно', fast: 'быстро' };
export const MODES = {
    normal: ['Обычно', 'как сложится'],
    slowburn: ['Слоуберн', 'сближение по шажку: рост мягче, ступени даются тяжело'],
    harsh: ['Суровый', 'доверие растёт туго, обиды бьют сильнее'],
    stormy: ['Бурный', 'всё сильнее в обе стороны: качели'],
};

export function cfg() {
    const s = A.settings();
    if (!s.trust2 || typeof s.trust2 !== 'object') s.trust2 = {};
    const c = s.trust2;
    for (const [k, v] of Object.entries({ on: true, stages: true, pace: true, streaks: true, rival: true, coldVal: 32, names: '' })) if (c[k] === undefined) c[k] = v;
    return c;
}
const on = () => !!A && A.settings().enabled !== false && cfg().on !== false;

function M() {
    const cm = A.chatMeta();
    if (!cm.trust2 || typeof cm.trust2 !== 'object') cm.trust2 = {};
    const t = cm.trust2;
    if (!t.allow || typeof t.allow !== 'object') t.allow = {};   // dk → [{ up, i }]
    if (!t.pace || typeof t.pace !== 'object') t.pace = {};      // имя → slow|norm|fast
    if (!Array.isArray(t.rivals)) t.rivals = [];                 // [{ who }]
    if (!Number.isInteger(t.since)) { t.since = Math.max(0, A.chatArr().length - 1); try { A.saveMeta(); } catch { /* */ } }
    return t;
}

// ───────────── ступени ─────────────

/** Ступени: свои из настроек («порог — название» по строке) или по умолчанию. Всегда по возрастанию, первая — с 0. */
export function stagesList() {
    const raw = String(cfg().names || '').trim();
    if (!raw) return DEFAULT_STAGES;
    const list = raw.split(/\n/).map(l => l.match(/^\s*(\d{1,3})\s*[—–:\-]\s*(.+?)\s*$/)).filter(Boolean)
        .map(m => [Math.max(0, Math.min(100, Number(m[1]))), m[2].slice(0, 30)]).sort((a, b) => a[0] - b[0]);
    if (list.length < 2) return DEFAULT_STAGES;
    list[0][0] = 0;
    return list;
}
export function stageIdx(v, st = stagesList()) { let k = 0; for (let n = 0; n < st.length; n++) if (v >= st[n][0]) k = n; return k; }
export function stageTop(k, st = stagesList()) { return k + 1 < st.length ? st[k + 1][0] - 1 : 100; }
export const stageName = (v, st = stagesList()) => st[stageIdx(v, st)][1];

const dk = (from, to) => H.dirKey(from, to);
function allowedMax(key, i) {
    let up = -1;
    for (const a of arr(M().allow[key])) if (a.i <= i && a.up > up) up = a.up;
    return up;
}

/** Темп персонажа: свой в этом чате или «обычно»; режим «Слоуберн» по умолчанию — медленно. */
export function paceOf(who) {
    const t = M();
    const k = Object.keys(t.pace).find(n => A.sameName(n, who));
    if (k && PACE[t.pace[k]]) return t.pace[k];
    return modeNow() === 'slowburn' ? 'slow' : 'norm';
}
export function modeNow() { const m = A.chatMeta().trust2?.mode; return MODES[m] ? m : 'normal'; }

// клипы: где ступень удержала рост — для «Разрешить» и заметки модели (dk → { i, sw, want, top })
const clips = new Map();

/** Крючок счёта шкал (index.js → relHooks.gate): темп, режим, потолок открытой ступени. Только доверие. */
export function trustGate({ from, to, f, cur, d, rec, i }) {
    if (f !== 'trust' || !on()) return cur + d;
    const t = M();
    if (!Number.isInteger(i) || i < t.since) return cur + d;
    const c = cfg();
    let dd = d;
    const mode = modeNow();
    if (mode === 'slowburn' && dd > 0) dd *= 0.6;
    if (mode === 'harsh') dd = dd > 0 ? dd * 0.7 : dd * 1.4;
    if (mode === 'stormy') dd *= 1.3;
    const key = rec?.key === true;
    if (dd > 0 && c.pace !== false) dd = Math.min(dd, PACE[paceOf(from)] * (key ? 3 : 1));
    dd = dd > 0 ? Math.max(1, Math.round(dd)) : Math.round(dd);
    let next = cur + dd;
    if (dd > 0 && c.stages !== false) {
        const st = stagesList();
        const open = Math.max(stageIdx(cur, st), allowedMax(dk(from, to), i));
        const top = stageTop(open, st);
        if (next > top) {
            clips.set(dk(from, to), { i, sw: A.chatArr()[i]?.swipe_id ?? 0, want: next, top, from: A.canonName(from), to: A.canonName(to) });
            next = Math.max(cur, top);
        }
    }
    return next;
}

/** Крючок старта пары (index.js → relHooks.cold): «Холодный старт» — с поста, где его включили. */
export function trustCold(a, b, i) {
    if (!on()) return null;
    const t = A.chatMeta().trust2;
    if (!t?.cold || !Number.isInteger(t.coldSince) || i < t.coldSince) return null;
    return Math.max(0, Math.min(60, Number(cfg().coldVal) || 32));
}

/** Где ступень держит: { from, to, top, stage, next } — свежие (до 12 постов назад), ещё живые. */
export function pendingStages() {
    if (!on() || cfg().stages === false || !A.hasChat()) return [];
    try { A.relationsState(); } catch { /* пересчёт заполнит clips */ }
    const chat = A.chatArr();
    const st = stagesList();
    const out = [];
    for (const [key, c] of clips) {
        const m = chat[c.i];
        if (!m || (m.swipe_id ?? 0) !== c.sw || chat.length - 1 - c.i > 12) { clips.delete(key); continue; }
        const r = A.relOf(c.from, c.to);
        if (!r || r.pin?.trust !== undefined) continue;
        const k = stageIdx(r.trust, st);
        if (r.trust < stageTop(k, st) - 1) continue;          // ушло вниз — уже не ждёт
        if (allowedMax(key, chat.length) > k) continue;         // уже разрешено
        if (k + 1 >= st.length) continue;
        out.push({ key, from: c.from, to: c.to, now: r.trust, stage: st[k][1], next: st[k + 1][1], k });
    }
    return out;
}

/** Разрешить ступень from → to: до up (индекс ступени), по умолчанию — следующую. С этого поста. */
export function allowStage(from, to, up = null) {
    const t = M();
    const key = dk(from, to);
    const r = A.relOf(from, to);
    const st = stagesList();
    const k = up ?? (stageIdx(r?.trust ?? 50, st) + 1);
    if (!Array.isArray(t.allow[key])) t.allow[key] = [];
    t.allow[key].push({ up: Math.min(st.length - 1, Math.max(0, k)), i: A.chatArr().length - 1 });
    if (t.allow[key].length > 20) t.allow[key].splice(0, t.allow[key].length - 20);
    clips.delete(key);
    A.saveMeta();
}

// ───────────── серии и застой ─────────────

/** { fire: N постов подряд растёт, ice: N постов без движения } по шкале доверия from → to. */
export function streakOf(from, to) {
    let s = [];
    try { s = H.relSeries(from, to, 'trust') || []; } catch { return { fire: 0, ice: 0 }; }
    if (s.length < 2) return { fire: 0, ice: 0 };
    let fire = 0;
    for (let n = s.length - 1; n > 0; n--) { if (s[n].v > s[n - 1].v) fire++; else break; }
    const L = A.chatArr().length;
    const last = s[s.length - 1];
    const lastMove = [...s].reverse().find((x, n, a) => n + 1 < a.length && x.v !== a[n + 1].v);
    const ice = lastMove ? Math.max(0, L - 1 - lastMove.i) : (last.i >= 0 ? L - 1 - last.i : 0);
    return { fire, ice };
}

// ───────────── Летописец: ключевые события ─────────────
// Своего ключа нет: scars.js уже просит у Летописца trustWhy с флагом key («ключевое событие»). Здесь флаг ложится
// на записи отношений этого поста (их читает счёт шкал), чтобы темп разрешил скачок.

export function trust2AfterPost(i, j) {
    if (!on()) return;
    const keys = arr(j?.trustWhy).filter(x => x?.key === true);
    const e = A.chronOf?.(i);
    if (!e || !Array.isArray(e.rel)) return;
    let ch = false;
    for (const r of e.rel) {
        const hit = keys.some(x => A.sameName(str(x?.from, 50), r.a) && A.sameName(str(x?.to, 50), r.b));
        if (hit && !r.key) { r.key = true; ch = true; }
        if (!hit && r.key) { delete r.key; ch = true; }
    }
    if (ch) A.saveMeta();
}

// ───────────── модели ─────────────

const scenePeople = () => [A.ctx().name1, ...(A.worldState().scene?.characters_present || [])].map(A.canonName).filter(Boolean);

export function trust2Prompt(type) {
    if (!on() || !A.hasChat() || type === 'quiet' || type === 'impersonate') return '';
    const out = [];
    const here = scenePeople();
    const inHere = (n) => here.some(h => A.sameName(h, n));
    const mode = modeNow();
    if (mode !== 'normal') out.push(`Отношения в этой истории — «${MODES[mode][0]}»: ${MODES[mode][1]}. Держи это в поведении, не объявляя.`);
    const held = pendingStages().filter(p => inHere(p.from) && inHere(p.to)).slice(0, 3);
    if (held.length) out.push(`Доверие держится на ступени: ${held.map(p => `${A.shortName(p.from)} к ${A.shortName(p.to)} — «${p.stage}»`).join('; ')}. Выше пока не поднимай: хочется большего — пусть это читается, но шаг ещё не сделан. Это про доверие, а не про любовь и близость: они какие есть.`);
    if (cfg().streaks !== false && A.chatArr().length % 3 === 0) {
        const bits = [];
        for (const p of Object.values(A.relationsState()).slice(0, 30)) {
            for (const [from, to] of [[p.a, p.b], [p.b, p.a]]) {
                if (!inHere(from) || !inHere(to)) continue;
                const s = streakOf(from, to);
                if (s.fire >= 3) bits.push(`${A.shortName(from)} всё больше доверяет ${A.shortName(to)} — уже несколько раз подряд, это видно`);
                else if (s.ice >= 40) bits.push(`доверие ${A.shortName(from)} к ${A.shortName(to)} давно стоит на месте — привычная дистанция`);
            }
        }
        if (bits.length) out.push(`${bits.slice(0, 2).join('; ')}.`);
    }
    // соперник: его рост с кем-то в сцене стоит ей чуточку тепла
    if (cfg().rival !== false) {
        const user = A.canonName(A.ctx().name1);
        const L = A.chatArr().length;
        for (const rv of M().rivals.slice(0, 4)) {
            for (let i = L - 1; i >= Math.max(0, L - 3); i--) {
                const e = A.chronOf?.(i);
                const hit = arr(e?.rel).find(r => A.sameName(r.a, rv.who) && !A.sameName(r.b, user) && ((r.trust || 0) >= 5 || (r.closeness || 0) >= 5) && inHere(r.b));
                if (hit) { out.push(`${A.shortName(rv.who)}, соперник ${A.shortName(user)}, сблизился с ${A.shortName(hit.b)} — это стоит ${A.shortName(user)} чуточку тепла ${A.shortName(hit.b)}: мелочь, но заметная.`); break; }
            }
        }
    }
    return out.length ? `[Доверие: ${out.join(' ')}]` : '';
}

// ───────────── вид ─────────────

const ladder = (v, st) => { const k = stageIdx(v, st); return `<span class="lf-t2-lad">${st.map((x, n) => `<i class="${n < k ? 'past' : n === k ? 'cur' : ''}" title="${esc(x[1])}"></i>`).join('')}</span>`; };

/** Психика персонажа: ступени к каждому, темп, серии, «Разрешить». */
export function trust2Html(who) {
    if (!on()) return '';
    const name = A.canonName(who);
    const user = A.canonName(A.ctx().name1);
    if (A.sameName(name, user)) return thinkHtml();
    const st = stagesList();
    const rows = [];
    const pend = pendingStages();
    for (const p of Object.values(A.relationsState())) {
        let to = null;
        if (A.sameName(p.a, name)) to = p.b; else if (A.sameName(p.b, name)) to = p.a; else continue;
        const r = A.relOf(name, to);
        if (!r) continue;
        rows.push({ to, v: r.trust, pin: r.pin?.trust !== undefined, s: cfg().streaks !== false ? streakOf(name, to) : { fire: 0, ice: 0 }, pend: pend.find(x => A.sameName(x.from, name) && A.sameName(x.to, to)) });
    }
    rows.sort((a, b) => (A.sameName(b.to, user) ? 1 : 0) - (A.sameName(a.to, user) ? 1 : 0) || b.v - a.v);
    const pace = paceOf(name);
    const head = `${A.sec('Ступени доверия', `темп: ${PACE_RU[pace]}`)}
    <div class="lf-chips">${Object.keys(PACE).map(k => `<button class="lf-chip${pace === k ? ' on' : ''}" data-act="t2-pace" data-who="${esc(name)}" data-v="${k}">${PACE_RU[k]}</button>`).join('')}</div>`;
    if (!rows.length) return `${head}<div class="lf-hint">Пока не к кому: доверие появится, когда Летописец запишет первые сдвиги.</div>`;
    return `${head}<div class="lf-t2">${rows.slice(0, 10).map(x => `<div class="lf-t2-r${x.pend ? ' pend' : ''}">${A.ava(x.to, 'xs')}
        <span class="lf-t2-t"><b>${esc(A.shortName(x.to))}</b><small>${esc(stageName(x.v, st))} · ${x.v}${x.pin ? ' 🔒' : ''}${x.s.fire >= 2 ? ` · 🔥${x.s.fire}` : ''}${x.s.ice >= 40 ? ' · ❄' : ''}</small>${ladder(x.v, st)}</span>
        ${x.pend ? `<span class="lf-t2-a"><button class="lf-btn small primary" data-act="t2-allow" data-from="${esc(name)}" data-to="${esc(x.to)}">Разрешить «${esc(x.pend.next)}»</button><button class="lf-chip" data-act="t2-upto" data-from="${esc(name)}" data-to="${esc(x.to)}">до…</button></span>` : ''}
    </div>`).join('')}</div>
    <div class="lf-hint">Выше открытой ступени доверие не растёт, пока ты не разрешишь. 🔥 — растёт подряд, ❄ — давно стоит.</div>`;
}

/** «Что о тебе думают»: каждый к ней — доверие, ступень, близость, любовь; ⚔ — соперник. */
export function thinkHtml() {
    if (!on()) return '';
    const user = A.canonName(A.ctx().name1);
    const st = stagesList();
    const rows = [];
    for (const p of Object.values(A.relationsState())) {
        const other = A.sameName(p.a, user) ? p.b : A.sameName(p.b, user) ? p.a : null;
        if (!other) continue;
        const r = A.relOf(other, user);
        if (r) rows.push({ who: other, r });
    }
    rows.sort((a, b) => b.r.trust - a.r.trust);
    const rv = M().rivals;
    const isRv = (n) => rv.some(x => A.sameName(x.who, n));
    if (!rows.length) return `${A.sec('Что о тебе думают')}<div class="lf-hint">Пока никто — появится с первыми сдвигами отношений.</div>`;
    const word = (r) => r.love >= 70 ? 'любит' : r.trust >= 78 ? 'верит' : r.trust >= 58 ? 'тепло' : r.trust >= 40 ? 'присматривается' : r.trust >= 18 ? 'не доверяет' : 'враждебен';
    return `${A.sec('Что о тебе думают', String(rows.length))}<div class="lf-t2 think">${rows.slice(0, 16).map(({ who, r }) => `<div class="lf-t2-r${isRv(who) ? ' rival' : ''}">${A.ava(who, 'xs')}
        <span class="lf-t2-t"><b>${esc(A.shortName(who))} — ${esc(word(r))}</b><small>доверие ${r.trust} · «${esc(stageName(r.trust, st))}» · близость ${r.closeness}${r.love ? ` · любовь ${r.love}` : ''}</small>${ladder(r.trust, st)}</span>
        <button class="lf-chip${isRv(who) ? ' on' : ''}" data-act="t2-rival" data-who="${esc(who)}" title="соперник: его рост с другими стоит тебе тепла">⚔</button>
    </div>`).join('')}</div>`;
}

/** Строка для «Колокольчика» и полки. */
export function trust2Inbox() {
    return pendingStages().map(p => ({ id: `t2:${p.key}`, ico: '🪜', t: `${A.shortName(p.from)} → ${A.shortName(p.to)}: упёрлось в «${p.stage}» — разрешить «${p.next}»?`, who: p.from }));
}

/** Мир → ⚙ (выключатели) — sw как у остальных; плюс режим и холодный старт этого чата. */
export function trust2CfgHtml(s, sw) {
    const c = cfg();
    const t = A.hasChat() ? (A.chatMeta().trust2 || {}) : {};
    return `${sw('on', 'Доверие 2.0: ступени, темп, режим, серии, соперник, «что о тебе думают»', c, 'trust2.on')}
        ${sw('stages', 'Ступени: выше открытой не растёт, пока не разрешишь', c, 'trust2.stages')}
        ${sw('pace', 'Темп: рост за пост не больше темпа персонажа (ключевое — втрое)', c, 'trust2.pace')}
        ${sw('streaks', '🔥 серии и ❄ застой — и модели раз в три ответа', c, 'trust2.streaks')}
        ${sw('rival', '⚔ Соперник: его рост с другими стоит тебе тепла', c, 'trust2.rival')}
        ${A.hasChat() ? `<div class="lf-field"><label>Режим отношений в этом чате</label><div class="lf-chips wrap">${Object.entries(MODES).map(([k, v]) => `<button class="lf-chip${(t.mode || 'normal') === k ? ' on' : ''}" data-act="t2-mode" data-v="${k}" title="${esc(v[1])}">${esc(v[0])}</button>`).join('')}</div></div>
        <label class="lf-switch"><input type="checkbox" data-act="t2-cold" ${t.cold ? 'checked' : ''}><span></span>🧊 Холодный старт в этом чате: новые незнакомцы — с доверия ${esc(c.coldVal)}</label>` : ''}
        <div class="lf-field"><label>Свои ступени <small>(«порог — название» по строке, пусто — по умолчанию)</small></label><textarea rows="4" data-set="trust2.names" placeholder="${esc(DEFAULT_STAGES.map(([v, n]) => `${v} — ${n}`).join('\n'))}">${esc(c.names || '')}</textarea></div>`;
}

export function trust2Click(act, el) {
    if (!act.startsWith('t2-')) return false;
    const t = M();
    switch (act) {
        case 't2-pace': {
            const who = A.canonName(el.dataset.who);
            const k = Object.keys(t.pace).find(n => A.sameName(n, who)) || who;
            t.pace[k] = el.dataset.v;
            break;
        }
        case 't2-allow': allowStage(el.dataset.from, el.dataset.to); A.toast('success', 'Ступень открыта — дальше доверие может расти', '🪜 Доверие', { timeOut: 2200 }); break;
        case 't2-upto': {
            const from = el.dataset.from, to = el.dataset.to;
            const st = stagesList();
            const r = A.relOf(from, to);
            const k = stageIdx(r?.trust ?? 50, st);
            A.openSheet(`🪜 ${esc(A.shortName(from))} → ${esc(A.shortName(to))}: до какой ступени`, `<div class="lf-chips wrap">${st.slice(k + 1).map(([, n], m) => `<button class="lf-chip" data-act="t2-upgo" data-from="${esc(from)}" data-to="${esc(to)}" data-k="${k + 1 + m}">${esc(n)}</button>`).join('')}</div>
                <div class="lf-hint">Откроются все ступени до выбранной; дальше доверие растёт само, по темпу.</div>`);
            return true;
        }
        case 't2-upgo': allowStage(el.dataset.from, el.dataset.to, Number(el.dataset.k)); A.closeSheet?.(); break;
        case 't2-rival': {
            const who = A.canonName(el.dataset.who);
            const has = t.rivals.some(x => A.sameName(x.who, who));
            t.rivals = has ? t.rivals.filter(x => !A.sameName(x.who, who)) : [...t.rivals, { who }];
            break;
        }
        case 't2-mode': {
            A.chatMeta().trust2.mode = el.dataset.v;
            break;
        }
        case 't2-cold': {
            const tt = A.chatMeta().trust2;
            tt.cold = !tt.cold;
            if (tt.cold && !Number.isInteger(tt.coldSince)) tt.coldSince = A.chatArr().length;
            break;
        }
        default: return false;
    }
    A.saveMeta(); A.saveSettings?.(); A.updatePrompt?.(); A.render?.();
    return true;
}
