// Карточки и группа. Своё окно к правой панели таверны: на телефоне удобнее, и править можно, даже если сама панель не
// открывается. Здесь: состав группы (порядок, кто молчит, добавить, убрать), как отвечают, — и любая карточка в
// боковой панели: описание, характер, первое сообщение, запасные приветствия, примеры, заметка в глубине, лорбук, картинка.
//
// Сохранение — как в «Лорбуках»: карточка берётся с СЕРВЕРА заново, и уходят только поля, которые правили. Поле успели
// изменить мимо окна — спрашиваю, чью версию оставить. Недописанное лежит в браузере, пока не сохранишь: окно можно закрыть.

import { icon } from './icons.js';
import { openWin, winRender, openSide, closeSide, sideRender, sideBox, winBox, winMod, sure, winOpen, askText, closeWin } from './win.js';

let A = null;
const esc = (v) => A.esc(v);
const ctx = () => A.ctx();
const DRAFT = 'lf_card_draft';

// ───────────── карточка ↔ форма (чистая логика — проверяется тестами) ─────────────

/** Перевод строки один на всех: поле ввода отдаёт \n, в карточке бывает \r\n — иначе нетронутое поле казалось бы правленым. */
const nl = (v) => String(v ?? '').replace(/\r\n?/g, '\n');
// поля, которые таверна держит дважды: сверху (первая версия карточки) и в data
const BOTH = { description: 'description', personality: 'personality', scenario: 'scenario', first_mes: 'first_mes', mes_example: 'mes_example', creator_notes: 'creatorcomment' };
const OWN = ['system_prompt', 'post_history_instructions'];
export const LABELS = { description: 'Описание', personality: 'Характер коротко', scenario: 'Обстоятельства', first_mes: 'Первое сообщение', mes_example: 'Примеры диалога', creator_notes: 'Заметки для себя',
    system_prompt: 'Главный промпт карточки', post_history_instructions: 'Указание после истории', greets: 'Запасные приветствия', note: 'Заметка в глубине', talk: 'Разговорчивость', world: 'Лорбук карточки' };

/** Карточка таверны → плоская форма. */
export function flat(ch) {
    const d = ch?.data || {}, x = d.extensions || {}, dp = x.depth_prompt || {}, f = {};
    for (const [k, v1] of Object.entries(BOTH)) f[k] = nl(d[k] || ch?.[v1]);
    for (const k of OWN) f[k] = nl(d[k]);
    f.greets = (Array.isArray(d.alternate_greetings) ? d.alternate_greetings : []).map(nl);
    const n = Number(dp.depth ?? 4), t = Number(x.talkativeness ?? ch?.talkativeness ?? 0.5);
    f.note = { prompt: nl(dp.prompt), depth: Number.isFinite(n) ? n : 4, role: String(dp.role || 'system') };
    f.talk = Number.isFinite(t) ? t : 0.5;
    f.world = String(x.world || '');
    return f;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const part = (f, k) => (k === 'greets' ? (f?.greets || []).filter(t => t.trim()) : f?.[k]);      // пустое приветствие — ещё не приветствие
/** Что правили: ключи формы, которые разошлись. */
export const changed = (base, cur) => Object.keys(LABELS).filter(k => !same(part(base, k), part(cur, k)));
/** Правки → тело запроса merge-attributes. Списки сервер кладёт целиком, объекты сливает — нетронутое остаётся как было. */
export function bodyOf(cur, keys) {
    const top = {}, data = {}, ext = {};
    for (const k of keys) {
        if (BOTH[k]) { top[BOTH[k]] = cur[k]; data[k] = cur[k]; }
        else if (OWN.includes(k)) data[k] = cur[k];
        else if (k === 'greets') data.alternate_greetings = cur.greets.filter(t => t.trim());
        else if (k === 'note') ext.depth_prompt = { ...cur.note };
        else if (k === 'talk') { top.talkativeness = cur.talk; ext.talkativeness = cur.talk; }
        else if (k === 'world') ext.world = cur.world;
    }
    if (Object.keys(ext).length) data.extensions = ext;
    return Object.keys(data).length ? { ...top, data } : top;
}

// ───────────── таверна ─────────────

const tavern = () => import('/script.js');
const groupsMod = () => import('/scripts/group-chats.js');
const headers = (o) => ctx().getRequestHeaders(o);
const chars = () => ctx().characters || [];
const byAv = (av) => chars().find(c => c.avatar === av);
const nameOf = (av) => byAv(av)?.name || String(av || '').replace(/\.png$/i, '');
const group = () => { const c = ctx(), id = c.groupId; return id ? (c.groups || []).find(g => String(g.id) === String(id)) || null : null; };
let bust = '';               // картинку сменили — старая из кэша не годится
const thumb = (av) => `/thumbnail?type=avatar&file=${encodeURIComponent(av)}${bust ? `&t=${bust}` : ''}`;
const full = (av) => `/characters/${encodeURIComponent(av)}${bust ? `?t=${bust}` : ''}`;

async function post(url, body) {
    const r = await fetch(url, { method: 'POST', headers: headers(), body: JSON.stringify(body), cache: 'no-cache' });
    if (!r.ok) { let why = ''; try { why = (await r.json())?.message || ''; } catch { /* без объяснений */ } throw new Error(`сервер не принял (${r.status})${why ? `: ${why}` : ''}`); }
    return r;
}
/** Карточка прямо с сервера, мимо памяти страницы. */
async function fresh(av) {
    const c = await (await post('/api/characters/get', { avatar_url: av })).json();
    if (!c?.name) throw new Error('сервер не отдал карточку');
    return c;
}
/** Сказать таверне, что карточка другая: список в памяти, её спрятанная форма, остальные расширки. */
async function told(av) {
    const T = await tavern();
    await T.getOneCharacter(av);
    const id = chars().findIndex(c => c.avatar === av);
    if (id < 0) return;
    if (document.getElementById('avatar_url_pole')?.value === av) try { T.select_selected_character(String(id), { switchMenu: false }); } catch (e) { console.warn('[Life] карточки: форма таверны', e); }
    const { eventSource, eventTypes: E } = ctx();
    if (E?.CHARACTER_EDITED) await eventSource.emit(E.CHARACTER_EDITED, { detail: { id, character: chars()[id] } });
}

// ───────────── черновик ─────────────

const ui = { q: '', add: false, av: '', base: null, cur: null, clash: null, back: false, books: [], stale: false, wait: false };
let dTimer = null;
const drafts = () => { try { const d = JSON.parse(localStorage.getItem(DRAFT) || '{}'); return d && typeof d === 'object' ? d : {}; } catch { return {}; } };
/** Правки каждой карточки — в браузере, пока не сохранены; держу пять последних. */
function keepDraft(now = false) {
    clearTimeout(dTimer);
    const put = () => {
        if (!ui.av || !ui.cur) return;
        try {
            const d = drafts(), had = !!d[ui.av], own = changed(ui.base, ui.cur);
            if (own.length) d[ui.av] = { base: ui.base, cur: ui.cur, at: Date.now() }; else delete d[ui.av];
            for (const k of Object.keys(d).sort((a, b) => d[b].at - d[a].at).slice(5)) delete d[k];
            if (own.length || had) { if (Object.keys(d).length) localStorage.setItem(DRAFT, JSON.stringify(d)); else localStorage.removeItem(DRAFT); }
        } catch { /* память браузера полна — черновик останется только на экране */ }
    };
    if (now) put(); else dTimer = setTimeout(put, 500);
}

// ───────────── окно ─────────────

const HOW = [[2, 'Вручную — кого позову'], [0, 'По ходу разговора'], [1, 'По порядку списка'], [3, 'По очереди, кто ещё не говорил']];
const MODE = [[0, 'Карточка того, кто говорит'], [1, 'Карточки всех, кроме молчащих'], [2, 'Карточки всех, и молчащих тоже']];
const opts = (list, now) => list.map(([v, t]) => `<option value="${v}"${Number(now) === v ? ' selected' : ''}>${t}</option>`).join('');
const face = (av) => `<i class="cd-ava"><img src="${esc(thumb(av))}" alt="" loading="lazy" onerror="this.remove()"></i>`;

function groupHtml(g) {
    const off = new Set(g.disabled_members || []);
    const row = (av, k) => `<div class="lw-entry cd-row${off.has(av) ? ' off' : ''}">
        <button class="lw-entry-m" data-act="cd-open" data-av="${esc(av)}">${face(av)}<span><b>${esc(nameOf(av))}</b><small>${byAv(av) ? (off.has(av) ? 'молчит' : 'отвечает') : 'карточки уже нет'}</small></span></button>
        <button class="lf-x" data-act="cd-up" data-av="${esc(av)}" aria-label="Выше"${k ? '' : ' disabled'}><i class="cd-ar">↑</i></button><button class="lf-x" data-act="cd-down" data-av="${esc(av)}" aria-label="Ниже"${k < g.members.length - 1 ? '' : ' disabled'}><i class="cd-ar">↓</i></button>
        <label class="lw-sw" title="отвечает"><input type="checkbox" data-in="cd-on" data-av="${esc(av)}"${off.has(av) ? '' : ' checked'}><i></i></label>
        <button class="lf-x" data-act="cd-out" data-av="${esc(av)}" aria-label="Убрать из группы">${icon('x')}</button></div>`;
    return `${A.sec('Группа', `${g.members.length} в составе`)}
        <div class="lf-field"><label>Название</label><input type="text" data-in="cd-gname" value="${esc(g.name || '')}"></div>
        <div class="lw-entries">${g.members.map(row).join('') || '<div class="lf-empty small">В группе никого.</div>'}</div>
        <div class="lw-row"><div class="lf-field"><label>Кто отвечает</label><select data-in="cd-how">${opts(HOW, g.activation_strategy ?? 0)}</select></div>
            <div class="lf-field"><label>Что видит модель</label><select data-in="cd-mode">${opts(MODE, g.generation_mode ?? 0)}</select></div></div>
        <label class="lf-switch"><input type="checkbox" data-in="cd-self"${g.allow_self_responses ? ' checked' : ''}><span></span>Один герой может ответить дважды подряд</label>`;
}

function listHtml() {
    const g = group(), q = A.norm(ui.q), inside = new Set(g?.members || []);
    const all = chars().filter(c => c?.avatar && (!q || A.norm(`${c.name} ${c.avatar} ${c.data?.character_version || ''}`).includes(q))).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ru'));
    const twin = new Map();
    for (const c of chars()) twin.set(c.name, (twin.get(c.name) || 0) + 1);
    const row = (c) => `<div class="lw-entry cd-row${ui.av === c.avatar ? ' cur' : ''}"><button class="lw-entry-m" data-act="cd-open" data-av="${esc(c.avatar)}">${face(c.avatar)}<span><b>${esc(c.name)}</b><small>${esc([c.data?.character_version, twin.get(c.name) > 1 ? c.avatar : '', inside.has(c.avatar) ? 'в группе' : ''].filter(Boolean).join(' · ')) || '&nbsp;'}</small></span></button>
        ${g && !inside.has(c.avatar) ? `<button class="lf-x" data-act="cd-in" data-av="${esc(c.avatar)}" aria-label="Добавить в группу">${icon('plus')}</button>` : ''}</div>`;
    return `${A.sec('Все карточки', String(chars().length))}
        <div class="lw-tools"><input type="search" data-in="cd-q" placeholder="Найти карточку" value="${esc(ui.q)}"></div>
        <div class="lf-chips wrap"><button class="lf-chip" data-act="cd-new">${icon('plus')} новая карточка</button><label class="lf-chip lw-file">${icon('upload')} из файла<input type="file" accept=".png,.json,.yaml,.yml,.charx,.byaf,image/png,application/json" multiple data-in="cd-file" hidden></label></div>
        <div class="lw-entries">${all.map(row).join('') || '<div class="lf-empty small">Никого не нашлось.</div>'}</div>`;
}

function mainHtml() {
    const g = group();
    return `${g ? groupHtml(g) : ''}${listHtml()}
        <div class="lf-hint">Имя карточки, теги, выгрузка и удаление — в панели таверны.</div>
        <button class="lf-btn ghost full" data-act="cd-stock">${icon('settings')} Открыть панель таверны</button>`;
}

// ───────────── карточка ─────────────

const AREAS = [
    ['description', 12, 'кто это: внешность, прошлое, привычки'],
    ['personality', 3, 'одной-двумя строками'],
    ['scenario', 3, 'где и при каких условиях всё происходит'],
    ['first_mes', 7, 'с него начинается новый чат'],
    ['mes_example', 6, 'как говорит; каждый кусок — с новой строки <START>'],
];
const REST = [
    ['system_prompt', 4, 'вместо главного промпта пресета, если тот это разрешает'],
    ['post_history_instructions', 3, 'уходит последним, после истории'],
    ['creator_notes', 3, 'модели не уходят'],
];
const size = (t) => (t ? `${t.length.toLocaleString('ru')} зн. · ~${Math.ceil(t.length / 3.2).toLocaleString('ru')} ток.` : 'пусто');
const area = ([k, rows, hint]) => `<div class="lf-field"><label>${LABELS[k]} <small>${esc(hint)}</small></label><textarea rows="${rows}" data-in="cd-f" data-k="${k}">${esc(ui.cur[k])}</textarea><small class="cd-n" data-n="${k}">${size(ui.cur[k])}</small></div>`;

function sideHtml() {
    if (ui.wait || !ui.cur) return '<div class="lf-empty small">Беру карточку с сервера…</div>';
    const f = ui.cur, g = group(), v = byAv(ui.av)?.data?.character_version;
    const greets = f.greets.map((t, i) => `<div class="cd-greet"><textarea rows="5" data-in="cd-greet" data-i="${i}">${esc(t)}</textarea><button class="lf-x" data-act="cd-greet-del" data-i="${i}" aria-label="Убрать приветствие">${icon('x')}</button></div>`).join('');
    const role = [['system', 'система'], ['user', 'я'], ['assistant', 'персонаж']].map(([r, t]) => `<option value="${r}"${f.note.role === r ? ' selected' : ''}>${t}</option>`).join('');
    const known = new Set([...ui.books, f.world].filter(Boolean));
    return `<div class="lw-card-head"><span class="lw-card-img"><img src="${esc(full(ui.av))}" alt="" onerror="this.onerror=null;this.src='${esc(thumb(ui.av))}'"></span>
            <div><h2>${esc(nameOf(ui.av))}</h2><small>${esc([v, ui.av].filter(Boolean).join(' · '))}</small>
            <div class="lf-chips wrap"><label class="lf-chip lw-file">${icon('image')} сменить картинку<input type="file" accept="image/png,image/jpeg,image/webp" data-in="cd-pic" hidden></label>${g && !g.members.includes(ui.av) ? `<button class="lf-chip" data-act="cd-in" data-av="${esc(ui.av)}">${icon('plus')} в группу</button>` : ''}</div></div></div>
        ${ui.back ? `<div class="lw-note">${icon('pencil')} Здесь твои несохранённые правки с прошлого раза. <button class="lf-link" data-act="cd-drop">выбросить их</button></div>` : ''}
        ${ui.clash ? `<div class="lw-warn">${icon('flag')} Пока ты правила, на сервере изменилось: ${ui.clash.keys.map(k => LABELS[k].toLowerCase()).join(', ')}.<div class="lf-actions"><button class="lf-btn primary" data-act="cd-force">Записать мои</button><button class="lf-btn" data-act="cd-theirs">Взять с сервера</button></div></div>` : ''}
        ${AREAS.map(area).join('')}
        ${A.sec('Запасные приветствия', f.greets.length ? String(f.greets.length) : '')}${greets}
        <div class="lf-chips wrap"><button class="lf-chip" data-act="cd-greet-add">${icon('plus')} ещё одно</button></div>
        <div class="lf-field"><label>${LABELS.world}</label><select data-in="cd-world"><option value="">— нет —</option>${[...known].sort((a, b) => a.localeCompare(b, 'ru')).map(n => `<option value="${esc(n)}"${n === f.world ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
        <details class="lw-more"><summary>Ещё <small>заметка в глубине, промпты карточки, разговорчивость</small></summary>
            <div class="lf-field"><label>${LABELS.note} <small>вставляется в историю на такой глубине от конца</small></label><textarea rows="3" data-in="cd-note">${esc(f.note.prompt)}</textarea></div>
            <div class="lw-row"><div class="lf-field half"><label>Глубина</label><input type="number" min="0" max="9999" inputmode="numeric" data-in="cd-depth" value="${f.note.depth}"></div><div class="lf-field half"><label>От кого</label><select data-in="cd-role">${role}</select></div></div>
            ${REST.map(area).join('')}
            <div class="lf-field"><label>${LABELS.talk} <small>для группы «по ходу разговора»</small></label><input type="range" min="0" max="1" step="0.05" data-in="cd-talk" value="${f.talk}"></div>
        </details>
        <div class="cd-save"><button class="lf-btn primary full" data-act="cd-save"${changed(ui.base, f).length ? '' : ' disabled'}>${icon('check')} Сохранить карточку</button></div>`;
}
/** Кнопка и счётчик — без перерисовки: иначе поле теряло бы курсор. */
function dirty(k = '') {
    const box = sideBox();
    const b = box?.querySelector('[data-act="cd-save"]');
    if (b) b.disabled = !changed(ui.base, ui.cur).length;
    const n = k && box?.querySelector(`[data-n="${k}"]`);
    if (n) n.textContent = size(ui.cur[k]);
    keepDraft();
}

async function show(av) {
    keepDraft(true);
    Object.assign(ui, { av, base: null, cur: null, clash: null, back: false, wait: true });
    openSide({ title: `${icon('idcard')} ${esc(A.cut(nameOf(av), 30))}`, html: sideHtml, onClose: () => { keepDraft(true); ui.av = ''; ui.cur = ui.base = null; if (winOpen('cards')) winRender(); } });
    try {
        const f = flat(await fresh(av));
        if (ui.av !== av) return;
        const d = drafts()[av];
        ui.wait = false;
        if (d?.cur && d.base && changed(d.base, d.cur).length) { ui.base = { ...f, ...d.base }; ui.cur = { ...f, ...d.cur }; ui.back = true; }
        else { ui.base = f; ui.cur = JSON.parse(JSON.stringify(f)); }
        sideRender();
    } catch (e) { if (ui.av === av) { closeSide(); throw e; } }
}

async function save(force = false) {
    const av = ui.av, cur = JSON.parse(JSON.stringify(ui.cur)), keys = changed(ui.base, cur);
    if (!keys.length) return;
    const there = flat(await fresh(av)), clash = keys.filter(k => !same(there[k], ui.base[k]) && !same(there[k], cur[k]));
    if (clash.length && !force) { ui.clash = { keys: clash, there }; sideRender(); sideBox().scrollTop = 0; return; }
    await post('/api/characters/merge-attributes', { avatar: av, ...bodyOf(cur, keys) });
    const now = flat(await fresh(av)), lost = keys.filter(k => k !== 'greets' && !same(now[k], cur[k]));
    if (lost.length) throw new Error(`не записалось: ${lost.map(k => LABELS[k].toLowerCase()).join(', ')}`);
    await told(av);
    if (ui.av === av) {
        ui.base = now; ui.clash = null; ui.back = false;
        ui.cur = changed(cur, ui.cur).length ? { ...now, ...Object.fromEntries(changed(cur, ui.cur).map(k => [k, ui.cur[k]])) } : JSON.parse(JSON.stringify(now));      // дописала, пока сохранялось, — не теряю
        keepDraft(true); sideRender();
    }
    A.toast('success', `Сохранила: ${keys.map(k => LABELS[k].toLowerCase()).join(', ')}`, `✦ ${esc(nameOf(av))}`, { timeOut: 2600 });
    try { A.updatePrompt?.(); } catch { /* */ }
}

/** Новая картинка: сервер переносит карточку в неё и сбрасывает уменьшенные копии. */
async function picture(av, file) {
    const f = new FormData();
    f.set('avatar', file, file.name || 'avatar.png');
    f.set('avatar_url', av);
    const r = await fetch('/api/characters/edit-avatar', { method: 'POST', headers: headers({ omitContentType: true }), body: f, cache: 'no-cache' });
    if (!r.ok) throw new Error(`картинка не загрузилась (${r.status})`);
    const old = [`/thumbnail?type=avatar&file=${encodeURIComponent(av)}`, `/characters/${encodeURIComponent(av)}`];
    bust = String(Date.now());
    await Promise.all(old.map(u => fetch(u, { cache: 'reload' }).catch(() => { })));       // чтобы и чат, и списки таверны взяли новую
    document.querySelectorAll('#chat .mes img, #rm_group_members img').forEach(i => { if ((i.getAttribute('src') || '').includes(`file=${encodeURIComponent(av)}`)) i.src = `${old[0]}&t=${bust}`; });
    await told(av);
}

// ───────────── группа ─────────────

async function saveGroup(g, { people = false } = {}) {
    const M = await groupsMod();
    if (people) await M.unshallowGroupMembers?.(g.id);
    await M.editGroup(g.id, false, false);
    ui.stale = true;         // спрятанная панель таверны показывает прежнее — обновлю, когда окно закроется
    try { A.updatePrompt?.(); A.renderSoon?.(); } catch { /* */ }
}
/** Панель таверны перечитывает группу по нажатию на её же вкладку. */
function restock() { if (!ui.stale || !group()) return; ui.stale = false; try { document.getElementById('rm_button_selected_ch')?.click(); } catch { /* */ } }

async function click(act, el) {
    const av = el.dataset.av, g = group();
    switch (act) {
        case 'cd-open': await show(av); winRender(); return;
        case 'cd-up': case 'cd-down': {
            const i = g?.members.indexOf(av) ?? -1, j = i + (act === 'cd-up' ? -1 : 1);
            if (i < 0 || j < 0 || j >= g.members.length) return;
            [g.members[i], g.members[j]] = [g.members[j], g.members[i]];
            await saveGroup(g); winRender(); return;
        }
        case 'cd-in': {
            if (!g || g.members.includes(av)) return;
            g.members.push(av);
            await saveGroup(g, { people: true });
            A.toast('success', `${esc(nameOf(av))} теперь в группе`, '✦ Карточки', { timeOut: 1800 });
            winRender(); if (ui.av === av) sideRender(); return;
        }
        case 'cd-out': {
            if (!g || !sure(el, '✓?')) return;
            g.members = g.members.filter(x => x !== av);
            g.disabled_members = (g.disabled_members || []).filter(x => x !== av);
            await saveGroup(g); winRender(); return;
        }
        case 'cd-new': {
            if (document.body.dataset.generating) throw new Error('таверна пишет ответ — заведу, когда допишет');      // список карточек пересобирается: номер того, кто говорит, поехал бы
            const name = await askText('Как зовут персонажа?');
            if (!name) return;
            const f = new FormData();
            for (const [k, v] of Object.entries({ ch_name: name, description: '', personality: '', scenario: '', first_mes: '', mes_example: '', creator_notes: '', system_prompt: '', post_history_instructions: '', tags: '', creator: '', character_version: '', talkativeness: '0.5', fav: 'false', world: '', depth_prompt_prompt: '', depth_prompt_depth: '4', depth_prompt_role: 'system', extensions: '{}' })) f.set(k, v);
            const r = await fetch('/api/characters/create', { method: 'POST', headers: headers({ omitContentType: true }), body: f, cache: 'no-cache' });
            if (!r.ok) throw new Error(`карточка не создалась (${r.status})`);
            const id = (await r.text()).trim();
            await (await tavern()).getCharacters();
            winRender(); await show(id); return;
        }
        case 'cd-stock': stock(); return;
        case 'cd-save': await A.withBusy(el, () => save(), 'Сохраняю…'); return;
        case 'cd-force': await A.withBusy(el, () => save(true), 'Сохраняю…'); return;
        case 'cd-theirs': { const c = ui.clash; if (!c) return; for (const k of c.keys) { ui.base[k] = c.there[k]; ui.cur[k] = JSON.parse(JSON.stringify(c.there[k])); } ui.clash = null; keepDraft(true); sideRender(); return; }
        case 'cd-drop': { const now = ui.av; ui.cur = JSON.parse(JSON.stringify(ui.base)); keepDraft(true); await show(now); return; }
        case 'cd-greet-add': ui.cur.greets.push(''); dirty(); sideRender(); sideBox()?.querySelector(`[data-in="cd-greet"][data-i="${ui.cur.greets.length - 1}"]`)?.focus(); return;
        case 'cd-greet-del': if (!ui.cur.greets[Number(el.dataset.i)]?.trim() || sure(el, '✓?')) { ui.cur.greets.splice(Number(el.dataset.i), 1); dirty(); sideRender(); } return;
        default: return;
    }
}

/** Панель самой таверны. Веб-патч на айфоне может открывать вместо неё это окно — на одно нажатие прошу его пропустить. */
function stock() {
    closeWin();
    setTimeout(() => { restock(); globalThis.__lfStockPanel = Date.now(); document.querySelector('#rightNavHolder > .drawer-toggle .drawer-icon')?.click(); }, 220);
}

function change(el) {
    const k = el?.dataset?.in, g = group();
    if (!k?.startsWith('cd-')) return false;
    const oops = (e) => { console.warn('[Life] карточки', e); A.toast('warning', esc(String(e?.message || e)), '✦ Карточки', { timeOut: 7000 }); };
    if (k === 'cd-on' && g) {
        const off = new Set(g.disabled_members || []);
        if (el.checked) off.delete(el.dataset.av); else off.add(el.dataset.av);
        g.disabled_members = [...off];
        saveGroup(g).then(() => winRender()).catch(oops);
    } else if (k === 'cd-how' && g) { g.activation_strategy = Number(el.value); saveGroup(g).catch(oops); }
    else if (k === 'cd-mode' && g) { g.generation_mode = Number(el.value); saveGroup(g).catch(oops); }
    else if (k === 'cd-self' && g) { g.allow_self_responses = el.checked; saveGroup(g).catch(oops); }
    else if (k === 'cd-world' && ui.cur) { ui.cur.world = el.value; dirty(); }
    else if (k === 'cd-role' && ui.cur) { ui.cur.note.role = el.value; dirty(); }
    else if (k === 'cd-pic' && el.files?.[0]) { const av = ui.av, f = el.files[0]; A.toast('info', 'Меняю картинку…', '✦ Карточки', { timeOut: 1500 }); picture(av, f).then(() => { if (ui.av === av) sideRender(); winRender(); A.toast('success', 'Картинка новая', `✦ ${esc(nameOf(av))}`, { timeOut: 2000 }); }).catch(oops); }
    else if (k === 'cd-file' && el.files?.length) { const f = [...el.files]; (async () => { await (await tavern()).processDroppedFiles(f); winRender(); })().catch(oops); }
    return true;
}

let qTimer = null;
function input(el) {
    const k = el?.dataset?.in;
    if (!k?.startsWith('cd-')) return false;
    if (k === 'cd-q') {
        ui.q = el.value;
        clearTimeout(qTimer);
        qTimer = setTimeout(() => { const pos = el.selectionStart; winRender(); const again = winBox()?.querySelector('[data-in="cd-q"]'); if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch { /* */ } } }, 220);
    } else if (k === 'cd-gname') { const g = group(); if (g && el.value.trim()) { g.name = el.value; clearTimeout(qTimer); qTimer = setTimeout(() => saveGroup(g).catch(() => { }), 700); } }
    else if (!ui.cur) return true;
    else if (k === 'cd-f') { ui.cur[el.dataset.k] = nl(el.value); dirty(el.dataset.k); }
    else if (k === 'cd-greet') { ui.cur.greets[Number(el.dataset.i)] = nl(el.value); dirty(); }
    else if (k === 'cd-note') { ui.cur.note.prompt = nl(el.value); dirty(); }
    else if (k === 'cd-depth') { const n = parseInt(el.value, 10); if (Number.isFinite(n) && n >= 0) { ui.cur.note.depth = n; dirty(); } }
    else if (k === 'cd-talk') { ui.cur.talk = Number(el.value); dirty(); }
    else return false;
    return true;
}

export async function openCards({ av = '' } = {}) {
    ui.q = '';
    openWin({ id: 'cards', title: `${icon('users')} Карточки и группа`, html: mainHtml, onClose: () => { keepDraft(true); restock(); } });
    try { const W = await import('/scripts/world-info.js'); ui.books = [...(W.world_names || [])]; } catch { ui.books = []; }
    if (av) await show(av);
}

export function initCards(api) {
    A = api;
    winMod({ pre: 'cd-', click, change, input });
}
