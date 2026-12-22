// Мечта всей жизни (1.1). У каждого главного героя — не у твоей персоны, она твоя — одна большая личная мечта из
// характера, прошлого и ценностей, с 3–5 этапами. Летописец отмечает этап, только когда тот ПРЯМО сбылся в посте;
// мечта меняется лишь после настоящего потрясения, а сбылась — уходит в «Прошлые» (с золотой ачивкой), и Летописец
// предлагает новую. Модель держит мечту тихим фоном — в выборе и мелочах, не вслух — раз в три твоих хода.
// Собирает умная модель по всей истории, карточкам и лорбукам: сама один раз на чат (в каждой эпохе — своя) или
// кнопкой в Персонаж → Жизнь → Психика; там же этапы тапом, правка и «переписать с пожеланием». Ничего не стирается:
// старые мечты остаются в «Прошлых» с тем, почему ушли.
// По мотивам «Внутреннего мира» (sloppyvrush/SillyTavern-InnerWorld, блок «Мечта всей жизни») — устройство своё.

import { str, arr, clone, mains, present, hereNow } from './hudkit.js';
import { achAward } from './ach.js';

let A = null;
export function initDream(api) { A = api; }
const esc = (v) => A.esc(v);

function cfg() {
    const s = A.settings();
    if (!s.dream || typeof s.dream !== 'object') s.dream = {};
    const c = s.dream;
    if (c.on === undefined) c.on = true;
    if (c.feed === undefined) c.feed = true;   // модель держит мечту тихим фоном
    if (c.auto === undefined) c.auto = true;   // собрать самой один раз на чат
    return c;
}
const on = () => cfg().on !== false;

function M() {
    const cm = A.chatMeta();
    if (!cm.dream || typeof cm.dream !== 'object') cm.dream = {};
    const s = cm.dream;
    if (!s.by || typeof s.by !== 'object') s.by = {};
    if (!s.undo || typeof s.undo !== 'object') s.undo = {};
    return s;
}
const keyOf = (name) => A.norm(A.canonName(name) || name);
function entry(name, make = false) {
    const s = M();
    const k = keyOf(name);
    if (!s.by[k] && make) s.by[k] = { name: A.canonName(name) || name, cur: null, past: [] };
    const e = s.by[k] || null;
    if (e && !Array.isArray(e.past)) e.past = [];
    return e;
}
const isMe = (name) => A.sameName(name, A.ctx().name1);
const uid = () => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

function sidOf(m) {
    if (!m) return '';
    const sw = Number(m.swipe_id ?? 0) || 0;
    const sd = (Array.isArray(m.swipe_info) && m.swipe_info[sw]?.send_date) || m.send_date || '';
    return sd ? `${sd}#${sw}` : `h:${A.hash(m.mes || '')}`;
}

/** Этапы из ответа модели или из правки: строки или { t, done }; «✓ » в начале — пройден. */
export function normSteps(v) {
    return arr(v).map(x => {
        if (typeof x === 'string') { const done = /^\s*[✓✔+]\s*/.test(x); return { t: str(x.replace(/^\s*[✓✔+]\s*/, ''), 90), done }; }
        return { t: str(x?.t, 90), done: !!x?.done };
    }).filter(x => x.t).slice(0, 5).map(x => ({ t: x.t, done: x.done, mes: -1, sid: '', at: 0 }));
}

/** Текущая мечта героя (или null). */
export function dreamOf(name) {
    try { return on() && A?.hasChat?.() ? entry(name)?.cur || null : null; } catch { return null; }
}
const doneN = (d) => d.steps.filter(x => x.done).length;
const nextStep = (d) => d.steps.find(x => !x.done) || null;

// ───────────── Летописец ─────────────

const RULE = `
dream — мечты героев из строки «Мечты»: что изменилось в ЭТОМ посте. [{"who":"имя","done":[номера этапов, которые сбылись ИМЕННО в этом посте],"change":"none|add|change|done","plus":"для add — короткое продолжение мечты («…вместе с ней»)","title":"для change и done — новая мечта","steps":["для change и done — 3–5 этапов новой мечты"],"why":"какое событие"}]. Этап сбылся — только если это прямо случилось в посте, а не обсуждалось. change — только после настоящего потрясения, которое переворачивает жизнь героя; done — мечта сбылась целиком (дай новую: title и steps). Мелочи мечту не трогают. Ничего не изменилось — [].`;

export function dreamChron() {
    if (!A?.hasChat?.() || !on()) return null;
    const rows = mains(A).map(n => [n, entry(n)?.cur]).filter(([, d]) => d);
    if (!rows.length) return null;
    const line = rows.map(([n, d]) => `${A.shortName(n)} — «${d.title}${d.plus ? ` ${d.plus}` : ''}»: ${d.steps.map((x, k) => `${k + 1}) ${x.t}${x.done ? ' ✓' : ''}`).join('; ')}`).join(' | ');
    return { key: '"dream": []', rule: RULE, tokens: 80, input: `Мечты: ${line}` };
}

/** Откатить то, что пост i сделал с мечтами (свайп, «перечитать», ✕ в «Что записал пост»). only — один герой. */
function revert(i, only = '') {
    const s = M();
    const u = s.undo[i];
    if (!u) return false;
    let n = 0;
    for (const [k, snap] of Object.entries(u.snap || {})) {
        if (only && k !== only) continue;
        // после этого поста мечту героя уже трогали (следующий пост, «перечитать» другого) — откат съел бы и их; оставляю
        if (Object.entries(s.undo).some(([j, v]) => v !== u && v?.snap?.[k] && ((v.seq ?? +j) > (u.seq ?? i)))) continue;
        s.by[k] = clone(snap);
        delete u.snap[k];
        n++;
    }
    if (!Object.keys(u.snap || {}).length) delete s.undo[i];
    return n > 0;
}

export function dreamAfterPost(i, j, m) {
    if (!on()) return;
    const msg = m || A.chatArr()[i];
    if (!msg || msg.is_system) return;
    const s = M();
    const sid = sidOf(msg);
    let changed = revert(i);
    const snap = {};
    const heroes = mains(A);
    for (const r of arr(j?.dream).slice(0, 4)) {
        const name = heroes.find(n => A.sameName(n, str(r?.who, 60)) || A.norm(A.shortName(n)) === A.norm(str(r?.who, 60)));
        if (!name || isMe(name)) continue;
        const e = entry(name);
        const d = e?.cur;
        if (!d) continue;
        const k = keyOf(name);
        const before = clone(e);
        let did = false;
        const short = A.shortName(name);
        for (const n of arr(r.done).map(Number)) {
            const st = Number.isInteger(n) ? d.steps[n - 1] : null;
            if (!st || st.done) continue;
            Object.assign(st, { done: true, mes: i, sid, at: Date.now() });
            did = true;
            A.toast?.('success', `${esc(short)}: «${esc(st.t)}»`, '🌠 Этап мечты', { timeOut: 5000 });
        }
        const ch = str(r.change, 10);
        if (ch === 'add' && str(r.plus, 80) && !d.plus) { d.plus = str(r.plus, 80); d.plusMes = i; did = true; }
        const steps = normSteps(r.steps);
        const title = str(r.title, 90);
        if ((ch === 'change' || ch === 'done') && title && steps.length >= 3 && A.norm(title) !== A.norm(d.title)) {
            e.past.push({ ...d, end: ch, endMes: i, endSid: sid, endWhy: str(r.why, 160), endAt: Date.now() });
            e.cur = { id: uid(), title, plus: '', why: str(r.why, 160), steps, since: i, src: 'post', at: Date.now() };
            did = true;
            if (ch === 'done') fulfilled(name, d, i);
            else A.toast?.('info', `${esc(short)}: теперь — «${esc(title)}»`, '🌠 Мечта сменилась', { timeOut: 7000 });
        }
        if (did) { snap[k] = before; changed = true; }
    }
    if (Object.keys(snap).length) { s.seq = (Number(s.seq) || 0) + 1; s.undo[i] = { sid, snap, seq: s.seq }; }
    // держу откат только для свежих постов: свайпают и перечитывают последние
    const keys = Object.keys(s.undo).map(Number).sort((a, b) => a - b);
    for (const k of keys.slice(0, Math.max(0, keys.length - 40))) delete s.undo[k];
    if (changed) { A.saveMeta(); A.updatePrompt?.(); }
    autoFill();
}

/** Мечта сбылась: тост и золотая ачивка. */
function fulfilled(name, d, i) {
    const short = A.shortName(name);
    A.toast?.('success', `${esc(short)}: «${esc(d.title)}»`, '🌠 Мечта сбылась!', { timeOut: 9000 });
    try { achAward({ title: A.cut(d.title, 64), desc: `${short}: мечта всей жизни сбылась`, emoji: '🌠', kind: 'story', tier: 'gold', who: [name] }, i, 'dream'); } catch { /* ачивки выключены */ }
}

// ───────────── заметка модели ─────────────

export function dreamPrompt(type) {
    if (!A?.hasChat?.() || !on() || !cfg().feed || type === 'quiet' || type === 'impersonate') return '';
    const chat = A.chatArr();
    const turns = chat.filter(m => m?.is_user).length;
    if (turns % 3 !== 0) return '';   // раз в три её хода: фон, а не тема каждого ответа
    const here = hereNow(A);
    const rows = mains(A).filter(n => !here.length || here.some(h => A.sameName(h, n))).map(n => [n, entry(n)?.cur]).filter(([, d]) => d)
        .map(([n, d]) => { const nx = nextStep(d); return `${A.shortName(n)} — «${d.title}${d.plus ? ` ${d.plus}` : ''}»${nx ? ` (ближе всего: ${nx.t})` : ''}`; });
    if (!rows.length) return '';
    return `[Мечта всей жизни — тихий фон, не вслух и не тема ответа: просачивается в выбор, взгляд, мелочь, в то, на что уходит время. ${rows.slice(0, 3).join(' | ')}]`;
}

// ───────────── собрать по истории ─────────────

const FILL = (user) => `Ты помогаешь автору литературной ролевой истории на русском. По своду истории, карточкам и лорбукам дай каждому из перечисленных героев МЕЧТУ ВСЕЙ ЖИЗНИ — на момент истории в этом чате.
Мечта — одна большая личная цель, которая растёт из характера, прошлого и ценностей героя, а не из текущей сцены и не «победить злодея»: дом, дело, искупление, свобода, семья, вернуть утраченное… Живая и конкретная, её можно пощупать. Будущее, которого в истории ещё не было, не переноси.
3–5 этапов — шаги к ней от того, где герой сейчас; пройденные к этому моменту отметь done: true.
${user} может быть в мечте, только если между ними уже по-настоящему близкие отношения.
why — откуда мечта, одной фразой.
Ответь только JSON: {"dreams":[{"who":"имя","title":"мечта, 3–10 слов","why":"","steps":[{"t":"этап, 3–10 слов","done":false}]}]}`;

const ui = { busy: '' };

async function fill(names, wish = '') {
    const user = A.shortName(A.canonName(A.ctx().name1)) || 'персона';
    const date = str(A.worldState?.()?.timestamp?.story_date, 40);
    const cm = A.chatMeta();
    const ask = A.askFillJson || A.askJson;
    const j = await ask([{ role: 'system', content: FILL(user) }, { role: 'user', content: `Герои: ${names.join('; ')}.${date ? ` Дата истории: ${date}.` : ''}${wish ? `\nПожелание автора: ${wish}` : ''}` }], 2500, { check: (x) => Array.isArray(x?.dreams), what: 'Мечты' }, { world: true });
    if (A.chatMeta() !== cm) return 0;
    let n = 0;
    for (const r of arr(j?.dreams)) {
        const name = names.find(x => A.sameName(x, str(r?.who, 60)) || A.norm(A.shortName(x)) === A.norm(str(r?.who, 60)));
        const steps = normSteps(r?.steps);
        const title = str(r?.title, 90);
        if (!name || !title || steps.length < 3) continue;
        const e = entry(name, true);
        if (e.cur && !wish && e.cur.src === 'me') continue;   // вписанное руками без пожелания не трогаю
        if (e.cur) e.past.push({ ...e.cur, end: 'rewrite', endMes: A.chatArr().length - 1, endWhy: wish ? `переписана: ${A.cut(wish, 100)}` : 'пересобрана', endAt: Date.now() });
        e.cur = { id: uid(), title, plus: '', why: str(r?.why, 160), steps, since: A.chatArr().length - 1, src: 'fill', at: Date.now() };
        n++;
    }
    if (n) { A.saveMeta(); A.updatePrompt?.(); }
    return n;
}

/** Один раз на чат — само, после первого же поста: у героев нет мечты, а включено «собрать самой». */
function autoFill() {
    try {
        const s = M();
        if (!cfg().auto || s.auto || ui.busy) return;
        const need = mains(A).filter(n => !entry(n)?.cur);
        if (!need.length) { s.auto = true; return; }
        s.auto = true;
        A.saveMeta();
        ui.busy = 'auto';
        fill(need).then(n => {
            if (n) A.toast?.('success', `${n === 1 ? 'Мечта' : 'Мечты'} — в Персонаж → Жизнь → Психика`, '🌠 Собрала мечты героев', { timeOut: 6000 });
        }).catch(e => console.warn('[Life] мечта: сама', e)).finally(() => { ui.busy = ''; try { A.render?.(); } catch { /* */ } });
    } catch (e) { console.warn('[Life] мечта', e); }
}

// ───────────── вид: Персонаж → Жизнь → Психика ─────────────

export function dreamHtml(who) {
    if (!on() || !A?.hasChat?.() || isMe(who)) return '';
    const name = A.canonName(who) || who;
    if (!mains(A).some(n => A.sameName(n, name))) return '';
    const e = entry(name);
    const d = e?.cur;
    const busy = ui.busy && (ui.busy === 'auto' || ui.busy === keyOf(name));
    const past = (e?.past || []).slice().reverse();
    const pastHtml = past.length ? `<details class="lf-dream-past"><summary>Прошлые мечты · ${past.length}</summary>${past.map(p => `<div class="lf-dream-p ${esc(p.end)}"><b>«${esc(p.title)}»</b><small>${p.end === 'done' ? '✓ сбылась' : p.end === 'changed' ? '↻ сменилась' : '✎ переписана'}${p.endWhy ? ` — ${esc(p.endWhy)}` : ''}${p.endMes >= 0 ? ` · #${p.endMes}` : ''}</small></div>`).join('')}</details>` : '';
    const k = esc(name);
    if (!d) {
        return `${A.sec('🌠 Мечта', 'ещё нет')}
        <div class="lf-dream empty"><p>Большая личная цель героя — из характера и прошлого. Собирает умная модель по всей истории, карточке и лорбукам.</p>
        <div class="lf-chips wrap"><button class="lf-chip" data-act="drm-fill" data-who="${k}"${busy ? ' disabled' : ''}>${busy ? 'Читаю историю…' : `${A.icon('sparkles')} Собрать по истории`}</button><button class="lf-chip" data-act="drm-edit" data-who="${k}">${A.icon('pencil')} Вписать самой</button></div></div>${pastHtml}`;
    }
    const n = doneN(d), all = d.steps.length;
    const full = n === all;
    return `${A.sec('🌠 Мечта', `${n} из ${all}`)}
    <div class="lf-dream${full ? ' full' : ''}">
        <div class="lf-dream-t"><b>«${esc(d.title)}${d.plus ? ` ${esc(d.plus)}` : ''}»</b>${d.why ? `<small>${esc(d.why)}</small>` : ''}</div>
        <div class="lf-dream-bar"><i style="width:${Math.round((n / Math.max(1, all)) * 100)}%"></i></div>
        <div class="lf-dream-steps">${d.steps.map((x, idx) => `<button class="lf-dream-s${x.done ? ' done' : ''}" data-act="drm-step" data-who="${k}" data-n="${idx}"><i>${x.done ? '✓' : idx + 1}</i><span>${esc(x.t)}</span>${x.done && x.mes >= 0 ? `<small>#${x.mes}</small>` : ''}</button>`).join('')}</div>
        ${full ? '<div class="lf-hint">Все этапы пройдены — если мечта сбылась, отметь: уйдёт в «Прошлые» с золотой ачивкой.</div>' : ''}
        <div class="lf-chips wrap">
            ${full ? `<button class="lf-chip on" data-act="drm-done" data-who="${k}">🌠 Сбылась</button>` : ''}
            <button class="lf-chip" data-act="drm-edit" data-who="${k}">${A.icon('pencil')} Изменить</button>
            <button class="lf-chip" data-act="drm-wish" data-who="${k}"${busy ? ' disabled' : ''}>${busy ? 'Читаю историю…' : `${A.icon('sparkles')} Переписать с пожеланием`}</button>
        </div>
        <div class="lf-hint">Тап по этапу — пройден / нет. Летописец отмечает сам, когда этап прямо сбудется в посте. ${cfg().feed ? 'Модель держит мечту фоном раз в три твоих хода.' : 'Модели мечта сейчас не уходит.'}</div>
    </div>${pastHtml}`;
}

/** Строка для страницы героя (moon.js). */
export function dreamChip(who) {
    try {
        const d = dreamOf(who);
        return d ? `мечта: «${A.cut(d.title, 46)}» · ${doneN(d)}/${d.steps.length}` : '';
    } catch { return ''; }
}

function editHtml(name) {
    const d = entry(name)?.cur;
    return `<div class="lf-form">
        <div class="lf-field"><label>Мечта</label><input data-in="drm-title" value="${esc(d?.title || '')}" maxlength="90" placeholder="дом, где не надо спать с ножом под подушкой"></div>
        <div class="lf-field"><label>Откуда она</label><textarea data-in="drm-why" rows="2" maxlength="160">${esc(d?.why || '')}</textarea></div>
        <div class="lf-field"><label>Этапы — по одному в строке, «✓ » в начале — пройден</label><textarea data-in="drm-steps" rows="6">${esc((d?.steps || []).map(x => `${x.done ? '✓ ' : ''}${x.t}`).join('\n'))}</textarea></div>
        <div class="lf-actions"><button class="lf-btn primary" data-act="drm-save" data-who="${esc(name)}">${A.icon('check')} Сохранить</button></div>
    </div>`;
}

const wishHtml = (name) => `<div class="lf-form">
    <div class="lf-hint">Умная модель перепишет мечту ${esc(A.shortName(name))} по истории и твоему пожеланию. Старая уйдёт в «Прошлые».</div>
    <div class="lf-field"><label>Пожелание</label><textarea data-in="drm-wishtext" rows="3" placeholder="приземлённее; про семью; чтобы не про войну…"></textarea></div>
    <div class="lf-actions"><button class="lf-btn primary" data-act="drm-wishgo" data-who="${esc(name)}">${A.icon('sparkles')} Переписать</button></div>
</div>`;

const val = (sel) => document.querySelector(`#lf-app ${sel}`)?.value ?? '';

export async function dreamClick(act, el) {
    if (!act?.startsWith('drm-')) return false;
    const name = mains(A).find(n => A.sameName(n, el.dataset.who)) || el.dataset.who;
    if (!name || isMe(name)) return true;
    const chat = A.chatArr();
    const last = chat.length - 1;
    switch (act) {
        case 'drm-step': {
            const d = entry(name)?.cur;
            const st = d?.steps[Number(el.dataset.n)];
            if (!st) return true;
            if (st.done) Object.assign(st, { done: false, mes: -1, sid: '', at: 0 });
            else Object.assign(st, { done: true, mes: last, sid: sidOf(chat[last]), at: Date.now(), hand: true });
            break;
        }
        case 'drm-done': {
            const e = entry(name);
            const d = e?.cur;
            if (!d) return true;
            e.past.push({ ...d, end: 'done', endMes: last, endSid: sidOf(chat[last]), endWhy: 'отмечено руками', endAt: Date.now() });
            e.cur = null;
            fulfilled(name, d, last);
            break;
        }
        case 'drm-edit': A.openSheet(`🌠 Мечта · ${esc(A.shortName(name))}`, editHtml(name)); return true;
        case 'drm-wish': A.openSheet(`🌠 Мечта · ${esc(A.shortName(name))}`, wishHtml(name)); return true;
        case 'drm-save': {
            const title = str(val('[data-in="drm-title"]'), 90);
            const steps = normSteps(val('[data-in="drm-steps"]').split('\n'));
            if (!title || !steps.length) { A.toast('warning', 'Нужны мечта и хотя бы один этап', '🌠 Мечта'); return true; }
            const e = entry(name, true);
            const old = e.cur;
            // этапы, что уже были пройдены, помнят свой пост
            for (const st of steps) { const was = old?.steps.find(x => A.norm(x.t) === A.norm(st.t)); if (was?.done && st.done) Object.assign(st, { mes: was.mes, sid: was.sid, at: was.at }); }
            if (old && A.norm(old.title) !== A.norm(title)) e.past.push({ ...old, end: 'rewrite', endMes: last, endWhy: 'переписана руками', endAt: Date.now() });
            e.cur = { id: old && A.norm(old.title) === A.norm(title) ? old.id : uid(), title, plus: old && A.norm(old.title) === A.norm(title) ? old.plus || '' : '', why: str(val('[data-in="drm-why"]'), 160), steps, since: old?.since ?? last, src: 'me', at: Date.now() };
            A.closeSheet?.();
            break;
        }
        case 'drm-fill':
        case 'drm-wishgo': {
            if (ui.busy) return true;
            const wish = act === 'drm-wishgo' ? str(val('[data-in="drm-wishtext"]'), 300) : '';
            if (act === 'drm-wishgo' && !wish) { A.toast('warning', 'Напиши пожелание', '🌠 Мечта'); return true; }
            ui.busy = keyOf(name);
            A.closeSheet?.();
            A.render();
            try {
                const n = await fill([name], wish);
                A.toast(n ? 'success' : 'info', n ? `«${esc(entry(name)?.cur?.title || '')}»` : 'Модель не прислала мечту', '🌠 Мечта', { timeOut: 5000 });
            } catch (e) {
                console.warn('[Life] мечта', e);
                A.toast('warning', esc(String(e?.message || e)), '🌠 Мечта');
            } finally { ui.busy = ''; }
            break;
        }
        default: return false;
    }
    A.saveMeta();
    A.updatePrompt?.();
    A.render();
    return true;
}

// ───────────── «Что записал пост» ─────────────

export function dreamRecs(i) {
    if (!on() || !A?.hasChat?.()) return [];
    const s = M();
    const u = s.undo[i];
    if (!u) return [];
    const out = [];
    for (const k of Object.keys(u.snap || {})) {
        const e = s.by[k];
        if (!e) continue;
        const short = A.shortName(e.name);
        const bits = [];
        for (const st of e.cur?.steps || []) if (st.done && st.mes === i) bits.push(`этап «${st.t}» ✓`);
        for (const p of e.past) if (p.endMes === i && p.end !== 'rewrite') bits.push(`«${p.title}» ${p.end === 'done' ? 'сбылась' : 'сменилась'}`);
        if (e.cur?.since === i && e.cur.src === 'post') bits.push(`новая мечта «${e.cur.title}»`);
        if (e.cur?.plusMes === i) bits.push(`мечта: ${e.cur.plus}`);
        if (bits.length) out.push({ id: `drm:${k}`, g: 'Мечта', icon: 'star', t: `🌠 ${short}: ${bits.join('; ')}`, del: () => { revert(i, k); } });
    }
    return out;
}

export const _dream = { cfg, M, entry, revert, fill, ui };
