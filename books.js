// Библиотека лорбуков. Стоковый список ST — одна длинная выпадашка, а редактор записи — простыня из сорока полей,
// где легко вставить не туда. Здесь: папки любой глубины (хранятся в настройках Life — сами лорбуки не трогаются),
// вид списком или плитками, поиск; у книги — записи с выключателями; у записи — редактор в боковой панели:
// на виду название, когда срабатывает, ключи, текст, куда вставлять, порядок и вероятность, остальное — в шторке.
//
// Главное правило сохранения: перед каждой записью книга берётся с СЕРВЕРА заново, в ней меняется только то, что
// правили, и она уходит обратно. Иначе окно, открытое час назад, затирало бы правки, которые приехали на сервер мимо него.
// Если сама запись на сервере успела измениться — спросим, чью версию оставить. Метки ядра «Священный таймлайн»
// (эпохи, даты, тайна и кто знает — поле gc) и всё, чего редактор не показывает, сохраняются как были.
//
// 0.82 (по мотивам My Lorebook Manager, код свой): обложки (аватар персонажа у его основной книги или своя картинка),
// теги, вид «в этом чате» с причинами (чат, карточка, везде, эпоха), мультивыбор и быстрое «везде» на карточке,
// статистика (записи, ключи, токены — сколько съедают постоянные записи, тяжёлые записи, размер), мультиимпорт,
// выгрузка книги в .json и нескольких — одним .zip. Обложки и теги живут в настройках Life, лорбуки не меняются.

import { icon } from './icons.js';
import { openWin, winRender, openSide, closeSide, sideRender, sideBox, winBox, winMod, sure, winOpen, askText } from './win.js';
import { activeBooks } from './lore.js';
import { makeZip, download } from './zip.js';

let A = null;
export function initBooks(api) { A = api; winMod({ pre: 'lb-', click, change, input }); }
/** Модуль поднят (для соседей, которые сохраняют записи через commitEntry). */
export const booksReady = () => !!A;
const esc = (v) => A.esc(v);
/** Метка ядра «Священный таймлайн» у записи: что именно на ней стоит — эпохи, даты, тайна. */
function gcTag(e) {
    const g = e?.gc;
    if (!g || typeof g !== 'object') return '';
    const eras = Array.isArray(g.eras) ? g.eras.filter(Boolean) : [];
    const bits = [eras.length ? (eras.length <= 2 ? eras.join(', ') : `эпох: ${eras.length}`) : '', !eras.length && (g.from || g.to) ? 'даты' : '', g.secret ? 'тайна' : ''].filter(Boolean);
    return `<em class="gc">${esc(bits.join(' · ') || 'метки ядра')}</em>`;
}
const str = (v, n = 200) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

async function WI() { for (const p of ['/scripts/world-info.js', '../../../world-info.js']) { try { const m = await import(p); if (m?.loadWorldInfo) return m; } catch { /* следующий путь */ } } return null; }

function cfg() {
    const s = A.settings();
    if (!s.books || typeof s.books !== 'object') s.books = {};
    const c = s.books;
    if (!Array.isArray(c.folders)) c.folders = [];          // { id, name, parent }
    if (!c.at || typeof c.at !== 'object') c.at = {};       // книга → папка
    if (!c.tags || typeof c.tags !== 'object') c.tags = {};   // книга → [теги]
    if (!c.covers || typeof c.covers !== 'object') c.covers = {};   // книга → своя обложка
    if (c.view !== 'grid') c.view = 'list';
    return c;
}

const ui = { folder: '', q: '', book: '', eq: '', filter: 'all', names: [], active: [], global: [], counts: {}, data: null, err: '', entry: null, moving: false,
    virt: '', tag: '', multi: false, sel: new Set(), why: {}, auto: {}, stats: {}, chatTok: null };

// ───────────── 0.82: теги, обложки, статистика (чистая логика — проверяется тестами) ─────────────

/** Теги книги (нормализованные, без повторов). */
export const bookTags = (c, n) => [...new Set((Array.isArray(c?.tags?.[n]) ? c.tags[n] : []).map(t => String(t).trim()).filter(Boolean))];
/** Все теги библиотеки с числом книг: [[тег, n]] по убыванию. */
export function allTags(c, names) {
    const by = new Map();
    for (const n of names) for (const t of bookTags(c, n)) by.set(t, (by.get(t) || 0) + 1);
    return [...by.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'));
}
const est = (t) => Math.ceil(String(t || '').length / 3.2);   // токенов примерно (кириллица ~3 знака на токен)
/** Статистика книги по данным с сервера (токены — оценка; точные считает таверна, если может). */
export function statsOf(data) {
    const all = Object.values(data?.entries || {});
    const on = all.filter(e => !e.disable);
    const cons = on.filter(e => e.constant);
    const keys = all.reduce((a, e) => a + (Array.isArray(e.key) ? e.key.length : 0) + (Array.isArray(e.keysecondary) ? e.keysecondary.length : 0), 0);
    const heavy = on.map(e => ({ uid: e.uid, name: e.comment || (e.key || []).join(', ') || `#${e.uid}`, tok: est(e.content), cons: !!e.constant })).sort((a, b) => b.tok - a.tok).slice(0, 8);
    return {
        n: all.length, on: on.length, off: all.length - on.length, cons: cons.length, vec: on.filter(e => e.vectorized).length, keys,
        noKeys: on.filter(e => !e.constant && !e.vectorized && !(e.key || []).length).length,
        tok: on.reduce((a, e) => a + est(e.content), 0), tokCons: cons.reduce((a, e) => a + est(e.content), 0),
        chars: all.reduce((a, e) => a + String(e.content || '').length, 0), size: JSON.stringify(data || {}).length, heavy,
    };
}
const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} МБ` : `${Math.max(1, Math.round(n / 1024))} КБ`);
const tk = (n) => (n >= 10000 ? `${Math.round(n / 1000)} тыс.` : String(n));

// ───────────── папки (чистая логика — проверяется тестами) ─────────────

export const folderPath = (folders, id) => { const out = []; const seen = new Set(); for (let f = folders.find(x => x.id === id); f && !seen.has(f.id); f = folders.find(x => x.id === f.parent)) { seen.add(f.id); out.unshift(f); } return out; };
export const folderKids = (folders, id) => folders.filter(f => (f.parent || '') === (id || '')).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
/** Все папки внутри (и сама): чтобы не дать вложить папку в собственную внучку. */
export function folderTree(folders, id) { const out = [id]; for (let k = 0; k < out.length; k++) for (const f of folders) if ((f.parent || '') === out[k] && !out.includes(f.id)) out.push(f.id); return out; }
/** Книги папки; у корня — те, что ни в одной (или в папке, которой уже нет). */
export function booksIn(names, at, folders, id) { const live = new Set(folders.map(f => f.id)); return names.filter(n => (live.has(at[n]) ? at[n] : '') === (id || '')); }
/** Сколько книг в папке вместе с вложенными. */
export const folderCount = (names, at, folders, id) => { const tree = new Set(folderTree(folders, id)); return names.filter(n => tree.has(at[n])).length; };
/** Предложить папки по началу названия («2014 · Город», «2014 · Люди»): [{ name, books }] — только где книг две и больше. */
export function suggestFolders(names) {
    const by = new Map();
    for (const n of names) { const m = /^(.{2,24}?)\s*(?:·|—|–| - |:)\s+\S/.exec(n); if (!m) continue; const k = m[1].trim(); by.set(k, [...(by.get(k) || []), n]); }
    return [...by.entries()].filter(([, v]) => v.length >= 2).map(([name, books]) => ({ name, books })).sort((a, b) => b.books.length - a.books.length);
}

// ───────────── сервер ─────────────

const headers = () => { try { return A.ctx().getRequestHeaders(); } catch { return { 'Content-Type': 'application/json' }; } };

/** Книга прямо с сервера, мимо кэша таверны. */
async function fresh(name) {
    const r = await fetch('/api/worldinfo/get', { method: 'POST', headers: headers(), body: JSON.stringify({ name }), cache: 'no-cache' });
    if (!r.ok) throw new Error(`сервер не отдал лорбук «${name}» (${r.status})`);
    const data = await r.json();
    if (!data || typeof data !== 'object' || !data.entries || typeof data.entries !== 'object') throw new Error(`лорбук «${name}» пришёл пустым — не сохраняю поверх`);
    return data;
}

export const entrySig = (e) => A.hash(JSON.stringify(e ?? null));
/** 0.81: для Кодекса — книга прямо с сервера и модуль лорбуков таверны. */
export const freshBook = (name) => fresh(name);
export const wiModule = () => WI();

/**
 * Применить правку к записи на свежей книге. patch — { поле: значение } (поля записи ST), del — убрать запись.
 * baseSig — какой запись была, когда её открыли: изменилась на сервере — вернём { conflict } и ничего не запишем
 * (force — записать всё равно). Возвращает { ok, entry, data } или { conflict: записьССервера }.
 */
export async function commitEntry(W, name, uid, patch, { baseSig = '', force = false, del = false, freshFn = fresh } = {}) {
    const data = await freshFn(name);
    const e = data.entries[uid];
    if (!e) throw new Error('этой записи на сервере уже нет — обнови список');
    if (baseSig && !force && entrySig(e) !== baseSig) return { conflict: e };
    if (del) {
        delete data.entries[uid];
        try { W.deleteWIOriginalDataValue?.(data, uid); } catch { /* */ }
    } else {
        for (const [k, v] of Object.entries(patch || {})) {
            if (v === undefined) { delete e[k]; continue; }   // «убрать поле» (метки ядра, когда их не осталось)
            e[k] = v;
            // книги из карточек держат вторую копию записей (originalData) — её правит та же функция, что у редактора ST
            const key = W.originalWIDataKeyMap?.[k];
            if (key) { try { W.setWIOriginalDataValue?.(data, e.uid, key, v); } catch { /* */ } }
        }
        if ('disable' in (patch || {})) { try { W.setWIOriginalDataValue?.(data, e.uid, 'enabled', !e.disable); } catch { /* */ } }
    }
    await W.saveWorldInfo(name, data, true);
    try { W.reloadEditor?.(name); } catch { /* стоковый редактор закрыт */ }
    return { ok: true, entry: del ? null : e, data };
}

async function reloadNames() {
    const W = await WI();
    if (!W) { ui.err = 'Эта версия ST не отдаёт лорбуки расширениям.'; return null; }
    ui.err = '';
    ui.names = [...(W.world_names || [])].sort((a, b) => a.localeCompare(b, 'ru'));
    ui.global = [...(W.selected_world_info || [])];
    try { ui.active = A.hasChat?.() ? (await activeBooks(W)).books : []; } catch { ui.active = []; }
    // 0.82: почему книга в этом чате, и обложки-аватары (основная книга персонажа — его лицо)
    const why = {};
    const add = (n, r) => { if (!n) return; why[n] = why[n] || []; if (!why[n].includes(r)) why[n].push(r); };
    try {
        const c = A.ctx();
        if (A.hasChat?.() && c.chatMetadata?.world_info) add(c.chatMetadata.world_info, 'чат');
        for (const ch of (A.hasChat?.() ? A.chatCards?.() : null) || []) {
            if (ch?.data?.extensions?.world) add(ch.data.extensions.world, `карточка ${A.shortName(ch.name)}`);
            (W.world_info?.charLore || []).find(e => e.name === ch.avatar)?.extraBooks?.forEach(b => add(b, `доп. у ${A.shortName(ch.name)}`));
        }
        ui.global.forEach(b => add(b, 'везде'));
        const pl = c.powerUserSettings?.persona_description_lorebook;
        if (pl && ui.active.includes(pl)) add(pl, 'персона');
        for (const b of ui.active) if (!why[b]) add(b, 'эпоха');
        // подключённые к чату — это и то, что нашли причины (чат, карточки, везде), даже если общий сбор не ответил
        if (A.hasChat?.()) ui.active = [...new Set([...ui.active, ...Object.keys(why)])].filter(b => ui.names.includes(b));
    } catch { /* */ }
    ui.why = why;
    const auto = {};
    try { for (const ch of A.ctx().characters || []) { const b = ch?.data?.extensions?.world; if (b && ch.avatar && !auto[b]) auto[b] = `/thumbnail?type=avatar&file=${encodeURIComponent(ch.avatar)}`; } } catch { /* */ }
    ui.auto = auto;
    return W;
}

const coverOf = (n) => cfg().covers[n] || ui.auto[n] || '';
/** Обложка книги для соседей (Кодекс): своя или аватар персонажа, чья это основная книга. */
export function bookCover(n) {
    if (!A || !n) return '';
    const own = cfg().covers[n];
    if (own) return own;
    if (ui.auto[n]) return ui.auto[n];
    try { const ch = (A.ctx().characters || []).find(x => x?.data?.extensions?.world === n && x.avatar); return ch ? `/thumbnail?type=avatar&file=${encodeURIComponent(ch.avatar)}` : ''; } catch { return ''; }
}

/** Сколько постоянных записей уходит модели в этом чате — по всем подключённым книгам (оценка). */
async function chatTokens() {
    let tok = 0, n = 0;
    for (const b of ui.active) {
        try { const st = ui.stats[b] || (ui.stats[b] = statsOf(await fresh(b))); tok += st.tokCons; n += st.cons; } catch { /* книга не отдалась */ }
    }
    ui.chatTok = { tok, n };
    return ui.chatTok;
}

async function openBook(name) {
    ui.book = name; ui.eq = ''; ui.filter = 'all'; ui.data = null; ui.entry = null;
    closeSide();
    winRender();
    try { ui.data = await fresh(name); ui.counts[name] = Object.keys(ui.data.entries).length; } catch (e) { ui.err = String(e?.message || e); }
    if (ui.book === name) winRender();
}

// ───────────── вид: библиотека ─────────────

const isMemory = (e) => !!e?.stmemorybooks || /^\s*\d{1,4}\s*[-–—.:]\s*\S/.test(e?.comment || '');
const POS = [[0, 'до карточки'], [1, 'после карточки'], [5, 'до примеров'], [6, 'после примеров'], [2, 'над заметкой автора'], [3, 'под заметкой автора'], [4, 'в чат, на глубину'], [7, 'в свой слот (outlet)']];
const LOGIC = [[0, 'и любой из них'], [3, 'и все они'], [2, 'и ни одного из них'], [1, 'и не все они']];
const ROLE = [[0, 'системная'], [1, 'от игрока'], [2, 'от персонажа']];

function libraryHtml() {
    const c = cfg();
    if (ui.err && !ui.names.length) return `<div class="lf-empty small">${esc(ui.err)}</div>`;
    const q = A.norm(ui.q);
    const badge = (n) => `${ui.active.includes(n) ? `<i class="lw-b on" title="${esc((ui.why[n] || []).join(', ') || 'подключён к этому чату')}">${esc(ui.virt === 'chat' && ui.why[n]?.length ? ui.why[n].join(' · ') : 'в чате')}</i>` : ''}${ui.global.includes(n) && ui.virt !== 'chat' ? '<i class="lw-b" title="глобальный: во всех чатах">везде</i>' : ''}${bookTags(c, n).map(t => `<i class="lw-b tag">#${esc(t)}</i>`).join('')}`;
    const cover = (n) => { const u = coverOf(n); return u ? `<span class="lw-cover"><img src="${esc(u)}" alt="" loading="lazy" onerror="this.parentElement.classList.add('no');this.remove()"><i>${esc(n.trim().charAt(0).toUpperCase())}</i></span>` : (c.view === 'grid' ? `<span class="lw-book-l">${esc(n.trim().charAt(0).toUpperCase())}</span>` : icon('book')); };
    const bookCard = (n) => {
        const sel = ui.multi && ui.sel.has(n);
        const glob = ui.global.includes(n);
        return `<div class="lw-book${sel ? ' sel' : ''}${ui.multi ? ' multi' : ''}">
            <button class="lw-book-m" data-act="${ui.multi ? 'lb-pick' : 'lb-open'}" data-name="${esc(n)}">${ui.multi ? `<span class="lw-tick">${sel ? '✓' : ''}</span>` : ''}${cover(n)}<span class="lw-book-t"><b>${esc(n)}</b><small>${ui.counts[n] !== undefined ? `${ui.counts[n]} ${A.plural(ui.counts[n], 'запись', 'записи', 'записей')}` : ''}${badge(n)}</small></span></button>
            ${!ui.multi && !n.includes(',') ? `<button class="lw-qglob${glob ? ' on' : ''}" data-act="lb-qglob" data-name="${esc(n)}" title="${glob ? 'во всех чатах — снять' : 'включить во всех чатах'}">${icon('globe')}</button>` : ''}
        </div>`;
    };
    const tags = allTags(c, ui.names);
    const virtN = { chat: ui.active.length, global: ui.global.length };
    const tools = `<div class="lw-tools"><input type="search" data-in="lb-q" placeholder="Найти лорбук или #тег" value="${esc(ui.q)}">
        <button class="lf-chip${ui.multi ? ' on' : ''}" data-act="lb-multi" title="выбрать несколько">☑</button>
        <button class="lf-chip${c.view === 'grid' ? ' on' : ''}" data-act="lb-view" title="список или плитки">${icon(c.view === 'grid' ? 'blocks' : 'menu')}</button></div>
        <div class="lf-chips lw-virt">${[['', 'Папки'], ['chat', `В этом чате · ${virtN.chat}`], ['global', `Везде · ${virtN.global}`]].map(([k, l]) => `<button class="lf-chip${ui.virt === k ? ' on' : ''}" data-act="lb-virt" data-v="${k}">${l}</button>`).join('')}${tags.length ? tags.slice(0, 14).map(([t, n]) => `<button class="lf-chip${ui.tag === t ? ' on' : ''}" data-act="lb-tagf" data-v="${esc(t)}">#${esc(t)} <small>${n}</small></button>`).join('') : ''}</div>`;
    const bulk = ui.multi ? `<div class="lw-bulk"><b>Выбрано: ${ui.sel.size}</b>
        <button class="lf-chip" data-act="lb-bulk-all">все на экране</button>
        ${ui.sel.size ? `<button class="lf-chip" data-act="lb-bulk-glob" data-v="on">${icon('globe')} везде — вкл</button><button class="lf-chip" data-act="lb-bulk-glob" data-v="off">везде — выкл</button>
        <button class="lf-chip" data-act="lb-bulk-tag">+ тег</button><button class="lf-chip" data-act="lb-bulk-export">⇩ выгрузить${ui.sel.size > 1 ? ' .zip' : ''}</button>
        <select data-in="lb-bulk-move"><option value="">в папку…</option><option value="__root">— без папки —</option>${c.folders.map(f => ({ f, label: folderPath(c.folders, f.id).map(x => x.name).join(' › ') })).sort((x, y) => x.label.localeCompare(y.label, 'ru')).map(({ f, label }) => `<option value="${esc(f.id)}">${esc(label)}</option>`).join('')}</select>
        <button class="lf-chip warn" data-act="lb-bulk-del">${icon('trash')} удалить</button>` : ''}
        <button class="lf-chip" data-act="lb-multi">готово</button></div>` : '';
    const tok = ui.chatTok;
    const chatLine = ui.virt === 'chat' ? `<div class="lf-hint">${tok ? `Постоянные записи подключённых книг уходят модели в каждый ответ: ${tok.n} ${A.plural(tok.n, 'запись', 'записи', 'записей')}, ≈ ${tk(tok.tok)} токенов.${tok.tok > 20000 ? ' <b>Много</b> — часть истории может не влезть: проверь тяжёлые записи в «📊» книги.' : ''}` : '<button class="lf-chip" data-act="lb-chattok">≈ сколько токенов съедают постоянные записи</button>'}</div>` : '';
    const imp = `<label class="lf-chip lw-imp" title="json, lorebook или png — можно несколько сразу">${icon('upload')} Импорт<input type="file" multiple accept=".json,.lorebook,.png,application/json,image/png" data-in="lb-import" hidden></label>`;
    // поиск, «в этом чате», «везде», тег — плоским списком
    if (q || ui.virt || ui.tag) {
        let hit = ui.virt === 'chat' ? [...ui.active] : ui.virt === 'global' ? [...ui.global] : [...ui.names];
        if (ui.tag) hit = hit.filter(n => bookTags(c, n).includes(ui.tag));
        if (q) hit = hit.filter(n => A.norm(n).includes(q.replace(/^#/, '')) || bookTags(c, n).some(t => A.norm(t).includes(q.replace(/^#/, ''))));
        hit = hit.filter(n => ui.names.includes(n)).sort((x, y) => x.localeCompare(y, 'ru'));
        return `${tools}${bulk}${chatLine}<div class="lw-books ${c.view}">${hit.map(bookCard).join('') || `<div class="lf-empty small">${ui.virt === 'chat' ? 'К этому чату лорбуки не подключены.' : 'Ничего не нашлось.'}</div>`}</div>
        <div class="lf-chips wrap">${imp}</div>`;
    }
    const path = folderPath(c.folders, ui.folder);
    if (ui.folder && !path.length) ui.folder = '';
    const crumbs = `<div class="lw-crumbs"><button data-act="lb-folder" data-id="">${icon('folder')} Все</button>${path.map(f => `<i>›</i><button data-act="lb-folder" data-id="${esc(f.id)}">${esc(f.name)}</button>`).join('')}</div>`;
    const kids = folderKids(c.folders, ui.folder);
    const books = booksIn(ui.names, c.at, c.folders, ui.folder);
    const cur = path[path.length - 1];
    const sug = !ui.folder && !c.folders.length ? suggestFolders(ui.names).slice(0, 8) : [];
    return `${tools}${bulk}${crumbs}
    ${kids.length ? `<div class="lw-folders">${kids.map(f => `<button class="lw-folder" data-act="lb-folder" data-id="${esc(f.id)}">${icon('folder')}<b>${esc(f.name)}</b><small>${folderCount(ui.names, c.at, c.folders, f.id)}</small></button>`).join('')}</div>` : ''}
    <div class="lw-books ${c.view}">${books.map(bookCard).join('') || (kids.length ? '' : `<div class="lf-empty small">${ui.folder ? 'В папке пусто — открой лорбук и выбери ему эту папку.' : 'Лорбуков нет.'}</div>`)}</div>
    <div class="lf-chips wrap"><button class="lf-chip" data-act="lb-fnew">${icon('plus')} Папка${cur ? ` в «${esc(A.cut(cur.name, 16))}»` : ''}</button><button class="lf-chip" data-act="lb-new">${icon('plus')} Лорбук</button>${imp}
        ${cur ? `<button class="lf-chip" data-act="lb-fren" data-id="${esc(cur.id)}">${icon('pencil')} Переименовать папку</button><button class="lf-chip" data-act="lb-fdel" data-id="${esc(cur.id)}">${icon('trash')} Убрать папку</button>` : ''}</div>
    ${sug.length ? `${A.sec('Папки по названию', 'тап — создать')}<div class="lf-chips wrap">${sug.map(g => `<button class="lf-chip" data-act="lb-sug" data-name="${esc(g.name)}">${icon('folder')} ${esc(g.name)} · ${g.books.length}</button>`).join('')}</div>` : ''}
    <div class="lf-hint">Папки, теги и обложки живут в настройках Life: сами лорбуки и их подключения не меняются. Убрать папку — книги вернутся на уровень выше. 🌐 на карточке — включить книгу во всех чатах.</div>`;
}

// ───────────── вид: книга ─────────────

function bookHtml() {
    const c = cfg();
    const n = ui.book;
    const back = `<div class="lw-crumbs"><button data-act="lb-back">${icon('left')} К библиотеке</button></div>`;
    if (!ui.data) return `${back}<div class="lf-empty small">${ui.err ? esc(ui.err) : 'Загружаю…'}</div>`;
    const all = Object.values(ui.data.entries).sort((a, b) => (a.displayIndex ?? a.uid) - (b.displayIndex ?? b.uid));
    const q = A.norm(ui.eq);
    const pass = { all: () => true, on: (e) => !e.disable, const: (e) => !!e.constant && !e.disable, off: (e) => !!e.disable, mem: isMemory, gc: (e) => !!e.gc }[ui.filter] || (() => true);
    const shown = all.filter(pass).filter(e => !q || A.norm(`${e.comment} ${(e.key || []).join(' ')} ${e.content}`).includes(q));
    const cnt = (f) => all.filter(f).length;
    const chips = [['all', `все ${all.length}`], ['on', `включены ${cnt(e => !e.disable)}`], ['const', `постоянные ${cnt(e => e.constant && !e.disable)}`], ['off', `выключены ${cnt(e => e.disable)}`],
        ...(cnt(isMemory) ? [['mem', `память ${cnt(isMemory)}`]] : []), ...(cnt(e => e.gc) ? [['gc', `с метками эпох ${cnt(e => e.gc)}`]] : [])];
    const folders = c.folders.map(f => ({ f, label: folderPath(c.folders, f.id).map(x => x.name).join(' › ') })).sort((a, b) => a.label.localeCompare(b.label, 'ru'));
    const globalOk = !n.includes(',');   // команда /world делит имена по запятой
    const mark = (e) => (e.disable ? '<i class="lw-dot off" title="выключена"></i>' : e.constant ? '<i class="lw-dot const" title="постоянная"></i>' : e.vectorized ? '<i class="lw-dot vec" title="по смыслу (векторы)"></i>' : '<i class="lw-dot" title="по ключам"></i>');
    return `${back}
    <div class="lw-bookhead">${coverOf(n) ? `<span class="lw-cover big"><img src="${esc(coverOf(n))}" alt="" onerror="this.parentElement.classList.add('no');this.remove()"><i>${esc(n.trim().charAt(0).toUpperCase())}</i></span>` : ''}<div><h2>${esc(n)}</h2><small>${all.length} ${A.plural(all.length, 'запись', 'записи', 'записей')}${ui.active.includes(n) ? ` · в этом чате${ui.why[n]?.length ? ` (${esc(ui.why[n].join(', '))})` : ''}` : ''}${ui.global.includes(n) ? ' · глобальный' : ''}</small></div></div>
    <div class="lf-field row"><label>Папка</label><select data-in="lb-move"><option value="">— без папки —</option>${folders.map(({ f, label }) => `<option value="${esc(f.id)}"${c.at[n] === f.id ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select></div>
    <div class="lf-chips wrap lw-tagrow">${bookTags(c, n).map(t => `<span class="lf-chip on">#${esc(t)}<button data-act="lb-tag-del" data-v="${esc(t)}" title="убрать тег">×</button></span>`).join('')}<button class="lf-chip" data-act="lb-tag-add">+ тег</button>
        <label class="lf-chip" title="своя обложка; без неё у основной книги персонажа — его аватар">${icon('image')} обложка<input type="file" accept="image/*" data-in="lb-cover" hidden></label>${c.covers[n] ? '<button class="lf-chip" data-act="lb-cover-del">убрать обложку</button>' : ''}
        <button class="lf-chip" data-act="lb-stats">📊 статистика</button><button class="lf-chip" data-act="lb-export">⇩ .json</button></div>
    <div class="lw-tools"><input type="search" data-in="lb-eq" placeholder="Название, ключи, текст" value="${esc(ui.eq)}"><button class="lf-chip" data-act="lb-enew">${icon('plus')} Запись</button></div>
    <div class="lf-chips">${chips.map(([k, l]) => `<button class="lf-chip${ui.filter === k ? ' on' : ''}" data-act="lb-filter" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="lw-entries">${shown.map(e => `<div class="lw-entry${e.disable ? ' off' : ''}${ui.entry?.uid === e.uid ? ' cur' : ''}">
        <button class="lw-entry-m" data-act="lb-edit" data-uid="${e.uid}">${mark(e)}<span><b>${esc(e.comment || '(без названия)')}${isMemory(e) ? '<em>память</em>' : ''}${gcTag(e)}</b><small>${esc(A.cut((e.key || []).join(', ') || (e.constant ? 'всегда в промпте' : 'без ключей'), 90))}</small></span></button>
        <label class="lw-sw" title="включена"><input type="checkbox" data-in="lb-on" data-uid="${e.uid}"${e.disable ? '' : ' checked'}><i></i></label></div>`).join('') || '<div class="lf-empty small">Ничего не нашлось.</div>'}</div>
    <div class="lf-chips wrap">${globalOk ? `<button class="lf-chip${ui.global.includes(n) ? ' on' : ''}" data-act="lb-global">${icon('globe')} ${ui.global.includes(n) ? 'глобальный — снять' : 'сделать глобальным'}</button>` : ''}
        <button class="lf-chip" data-act="lb-reload">${icon('refresh')} С сервера заново</button><button class="lf-chip" data-act="lb-del">${icon('trash')} Удалить лорбук</button></div>
    <div class="lf-hint">Каждое сохранение берёт книгу с сервера заново и меняет в ней одну запись — правки, приехавшие на сервер мимо этого окна, не затираются. Переименовать книгу — в стоковом окне ST: там же перепривязываются карточки и чаты.</div>`;
}

const mainHtml = () => (ui.book ? bookHtml() : libraryHtml());

// ───────────── вид: запись ─────────────

const gcText = (g) => { try { return JSON.stringify(g, null, 1); } catch { return ''; } };
const strategy = (e) => (e.disable ? 'off' : e.constant ? 'const' : e.vectorized ? 'vec' : 'keys');

function entryHtml() {
    const d = ui.entry;
    if (!d) return '';
    const e = d.e;
    const st = strategy(e);
    const num = (k, label, v, ph = '') => `<div class="lf-field half"><label>${label}</label><input type="number" data-in="lb-${k}" value="${v ?? ''}" placeholder="${ph}"></div>`;
    const sel = (k, list, v) => `<select data-in="lb-${k}">${list.map(([id, l]) => `<option value="${id}"${Number(v ?? 0) === id ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    const chk = (k, label, v) => `<label class="lf-switch"><input type="checkbox" data-in="lb-${k}"${v ? ' checked' : ''}><span></span>${label}</label>`;
    const tri = (k, label, v) => `<div class="lf-field half"><label>${label}</label><select data-in="lb-${k}"><option value=""${v === null || v === undefined ? ' selected' : ''}>как в таверне</option><option value="1"${v === true ? ' selected' : ''}>да</option><option value="0"${v === false ? ' selected' : ''}>нет</option></select></div>`;
    const g = e.gc && typeof e.gc === 'object' ? e.gc : null;
    return `${d.conflict ? `<div class="lw-warn">${icon('flag')} Пока запись была открыта, она изменилась на сервере (её правили в другом окне или правка приехала на сервер мимо него).
            <div class="lf-actions"><button class="lf-btn" data-act="lb-theirs">Взять с сервера</button><button class="lf-btn primary" data-act="lb-mine">Сохранить моё поверх</button></div></div>` : ''}
        <div class="lf-field"><label>Название</label><input type="text" data-in="lb-comment" value="${esc(e.comment || '')}"></div>
        <div class="lf-field"><label>Когда срабатывает</label><div class="lf-seg lw-seg">${[['keys', 'по ключам'], ['const', 'всегда'], ...(st === 'vec' ? [['vec', 'по смыслу']] : []), ['off', 'выключена']].map(([k, l]) => `<button class="${st === k ? 'on' : ''}" data-act="lb-strat" data-v="${k}">${l}</button>`).join('')}</div><input type="hidden" data-in="lb-strat" value="${st}"></div>
        <div class="lf-field"><label>Ключи <small>через запятую; /регулярка/ — как есть</small></label><textarea rows="2" data-in="lb-key">${esc((e.key || []).join(', '))}</textarea></div>
        <div class="lf-field"><label>Дополнительные ключи</label><div class="lf-inline">${sel('selectiveLogic', LOGIC, e.selectiveLogic)}</div><textarea rows="2" data-in="lb-keysecondary" placeholder="пусто — хватит основных">${esc((e.keysecondary || []).join(', '))}</textarea></div>
        <div class="lf-field"><label>Содержимое <small data-out="lb-len">${String(e.content || '').length} зн.</small></label><textarea rows="12" class="lw-content" data-in="lb-content">${esc(e.content || '')}</textarea></div>
        <div class="lw-row"><div class="lf-field"><label>Куда вставлять</label>${sel('position', POS, e.position)}</div>${num('order', 'Порядок', e.order)}${num('probability', 'Вероятность, %', e.probability ?? 100)}</div>
        <details class="lw-more"${d.more ? ' open' : ''}><summary data-act="lb-more">Тонкие настройки</summary>
            <div class="lw-row">${num('depth', 'Глубина (для «в чат»)', e.depth)}<div class="lf-field half"><label>От чьего имени</label>${sel('role', ROLE, e.role)}</div>${num('scanDepth', 'Сколько постов смотреть', e.scanDepth, 'как в таверне')}</div>
            <div class="lw-row">${num('sticky', 'Держится постов', e.sticky, '—')}${num('cooldown', 'Отдыхает постов', e.cooldown, '—')}${num('delay', 'Не раньше поста', e.delay, '—')}</div>
            <div class="lw-row">${tri('caseSensitive', 'Регистр важен', e.caseSensitive)}${tri('matchWholeWords', 'Слово целиком', e.matchWholeWords)}<div class="lf-field half"><label>Группа</label><input type="text" data-in="lb-group" value="${esc(e.group || '')}"></div></div>
            ${chk('useProbability', 'Учитывать вероятность', e.useProbability !== false)}
            ${chk('excludeRecursion', 'Не срабатывать от других записей', e.excludeRecursion)}
            ${chk('preventRecursion', 'Не будить другие записи', e.preventRecursion)}
            ${chk('ignoreBudget', 'Не считать в бюджет лорбуков', e.ignoreBudget)}
            ${e.outletName || Number(e.position) === 7 ? `<div class="lf-field"><label>Имя слота (outlet)</label><input type="text" data-in="lb-outletName" value="${esc(e.outletName || '')}"></div>` : ''}
            <div class="lf-hint">Остальные поля записи (их тут нет) сохраняются как были.</div>
        </details>
        <details class="lw-more"${d.gcOpen ? ' open' : ''}><summary data-act="lb-gcmore">Эпоха и тайна <small>метки ядра «Священный таймлайн»${g ? '' : ' — нет'}</small></summary>
            <div class="lf-field"><label>Только в эпохах <small>id через запятую; пусто — во всех</small></label><input type="text" data-in="lb-gc-eras" value="${esc(Array.isArray(g?.eras) ? g.eras.join(', ') : '')}"></div>
            <div class="lw-row"><div class="lf-field half"><label>Действует с <small>ГГГГ-ММ[-ДД]</small></label><input type="text" data-in="lb-gc-from" value="${esc(g?.from ?? '')}"></div><div class="lf-field half"><label>по</label><input type="text" data-in="lb-gc-to" value="${esc(g?.to ?? '')}"></div></div>
            ${chk('gc-secret', 'Тайна: только тем, кто её знает', !!g?.secret)}
            ${g ? `<div class="lf-field"><label>Метки целиком <small>только смотреть: карту знания (knows) и остальное ведут скрипты ядра</small></label><pre class="lw-pre">${esc(gcText(g))}</pre></div>` : ''}
            <div class="lf-hint">Здесь правятся только эпохи, даты и флаг тайны. Кто знает тайну (knows), личное время и вид записи остаются как были.</div>
        </details>
        <div class="lf-actions"><button class="lf-btn primary" data-act="lb-save">${icon('check')} Сохранить</button><button class="lf-btn ghost" data-act="lb-dup">${icon('layers')} Копия</button><button class="lf-btn ghost" data-act="lb-edel">${icon('trash')} Удалить</button></div>`;
}

// ───────────── чтение формы ─────────────

/** Ключи из поля: через запятую или с новой строки; /регулярка/флаги — целиком, запятые внутри неё не делят. */
export function parseKeys(t) {
    const s = String(t || '').replace(/\r?\n/g, ',');
    const out = [];
    let i = 0;
    while (i < s.length) {
        while (i < s.length && /[\s,]/.test(s[i])) i++;
        if (i >= s.length) break;
        if (s[i] === '/') {
            let j = i + 1, closed = false;
            for (; j < s.length; j++) { if (s[j] === '\\') { j++; continue; } if (s[j] === '/') { closed = true; break; } }
            if (closed) {
                let k = j + 1;
                while (k < s.length && /[a-z]/i.test(s[k])) k++;
                if (/^\s*(,|$)/.test(s.slice(k))) { out.push(s.slice(i, k)); i = k; continue; }
            }
        }
        let j = s.indexOf(',', i);
        if (j < 0) j = s.length;
        const w = s.slice(i, j).trim();
        if (w) out.push(w);
        i = j + 1;
    }
    return out;
}
const splitKeys = parseKeys;

const numOr = (v, d) => { const s = String(v ?? '').trim(); if (!s) return d; const n = Number(s); return Number.isFinite(n) ? n : d; };
const triOf = (v) => (v === '1' ? true : v === '0' ? false : null);

/** Правка из формы: только поля, которые в ней есть; чего в форме нет — в патч не попадает. */
function readEntry(box, e) {
    const has = (k) => !!box.querySelector(`[data-in="lb-${k}"]`);
    const v = (k) => box.querySelector(`[data-in="lb-${k}"]`)?.value ?? '';
    const on = (k) => !!box.querySelector(`[data-in="lb-${k}"]`)?.checked;
    const st = v('strat') || strategy(e);
    const p = {
        comment: String(v('comment')).trim(), key: splitKeys(v('key')), keysecondary: splitKeys(v('keysecondary')), content: String(v('content')),
        selectiveLogic: numOr(v('selectiveLogic'), 0), position: numOr(v('position'), 0), order: numOr(v('order'), 100), probability: Math.max(0, Math.min(100, numOr(v('probability'), 100))),
        disable: st === 'off', constant: st === 'const' ? true : st === 'off' ? !!e.constant : false,
    };
    if (st === 'keys') p.vectorized = false;
    if (st === 'vec') { p.vectorized = true; p.constant = false; }
    if (has('depth')) Object.assign(p, {
        depth: numOr(v('depth'), e.depth ?? 4), role: numOr(v('role'), 0), scanDepth: numOr(v('scanDepth'), null), sticky: numOr(v('sticky'), null), cooldown: numOr(v('cooldown'), null), delay: numOr(v('delay'), null),
        caseSensitive: triOf(v('caseSensitive')), matchWholeWords: triOf(v('matchWholeWords')), group: String(v('group')).trim(),
        useProbability: on('useProbability'), excludeRecursion: on('excludeRecursion'), preventRecursion: on('preventRecursion'), ignoreBudget: on('ignoreBudget'),
    });
    if (has('outletName')) p.outletName = String(v('outletName')).trim();
    // метки ядра: меняем только три поля, остальное в gc — как было; пустые метки не заводим
    if (has('gc-eras')) {
        const g = e.gc && typeof e.gc === 'object' ? { ...e.gc } : {};
        const eras = String(v('gc-eras')).split(',').map(x => x.trim()).filter(Boolean);
        if (eras.length) g.eras = eras; else delete g.eras;
        for (const k of ['from', 'to']) { const t = String(v(`gc-${k}`)).trim(); if (t) g[k] = t; else delete g[k]; }
        if (on('gc-secret')) g.secret = true; else delete g.secret;
        if (Object.keys(g).length || e.gc) p.gc = Object.keys(g).length ? g : undefined;
    }
    // в патч — только то, что правда изменилось: меньше трогаем — меньше шансов что-то затереть
    const out = {};
    for (const [k, val2] of Object.entries(p)) if (JSON.stringify(val2 ?? null) !== JSON.stringify(e[k] ?? null)) out[k] = val2;
    return out;
}
export const readEntryForm = readEntry;

// ───────────── 0.82: статистика, выгрузка, импорт ─────────────

async function showStats(name) {
    ui.statsFor = name;
    let st = null;
    try { const data = await fresh(name); st = statsOf(data); ui.stats[name] = st; ui.counts[name] = st.n; } catch (e) { A.toast('warning', esc(String(e?.message || e)), '✦ Лорбуки'); return; }
    openSide({ title: `📊 ${esc(A.cut(name, 36))}`, html: () => statsHtml(name), onClose: () => { ui.statsFor = ''; } });
    // точные токены — токенайзером таверны (если он есть); до того — оценка
    try {
        const tc = A.ctx().getTokenCountAsync;
        if (typeof tc === 'function') {
            const data = ui.data && ui.book === name ? ui.data : await fresh(name);
            const on = Object.values(data.entries).filter(e => !e.disable);
            const [all, cons] = await Promise.all([tc(on.map(e => e.content || '').join('\n')), tc(on.filter(e => e.constant).map(e => e.content || '').join('\n'))]);
            if (Number.isFinite(all)) { st.tok = all; st.tokCons = Number.isFinite(cons) ? cons : st.tokCons; st.exact = true; if (ui.statsFor === name) sideRender(); }
        }
    } catch { /* остаётся оценка */ }
}

function statsHtml(name) {
    const st = ui.stats[name];
    if (!st) return '<div class="lf-empty small">Считаю…</div>';
    const row = (k, v, hint = '') => `<div class="lw-st"><span>${k}</span><b>${v}</b>${hint ? `<small>${hint}</small>` : ''}</div>`;
    const t = st.exact ? '' : '≈ ';
    return `<div class="lw-stats">
        ${row('Записей', st.n, `включены ${st.on} · выключены ${st.off}`)}
        ${row('Постоянные', st.cons, 'уходят модели в каждый ответ')}
        ${st.vec ? row('По смыслу (векторы)', st.vec) : ''}
        ${row('Ключей', st.keys, st.noKeys ? `без ключей и не постоянные: ${st.noKeys} — не сработают никогда` : '')}
        ${row('Токенов во включённых', `${t}${tk(st.tok)}`)}
        ${row('Из них постоянные', `${t}${tk(st.tokCons)}`, st.tokCons > 12000 ? '<b>много</b>: каждый ответ платит за них и теснит историю' : '')}
        ${row('Текста', `${tk(st.chars)} зн.`)}
        ${row('Файл', kb(st.size))}
    </div>
    ${st.heavy.length ? `${A.sec('Самые тяжёлые', 'тап — открыть запись')}<div class="lw-heavy">${st.heavy.map(h => `<button data-act="lb-heavy" data-uid="${esc(h.uid)}" data-name="${esc(name)}"><span>${h.cons ? '<i class="lw-dot const"></i>' : '<i class="lw-dot"></i>'}${esc(A.cut(h.name, 60))}</span><b>≈ ${tk(h.tok)}</b></button>`).join('')}</div>` : ''}
    <div class="lf-hint">Токены — ${st.exact ? 'токенайзером таверны' : 'оценка по длине текста'}. Однажды 63 тыс. токенов лорбуков уже вытеснили историю — следи за постоянными.</div>`;
}

async function exportBooks(names) {
    const list = names.filter(n => ui.names.includes(n));
    if (!list.length) return;
    const files = [];
    for (const n of list) { try { files.push({ name: `${n}.json`, data: JSON.stringify(await fresh(n), null, 4) }); } catch (e) { A.toast('warning', `«${esc(n)}» не отдался: ${esc(String(e?.message || e))}`, '✦ Лорбуки'); } }
    if (!files.length) return;
    if (files.length === 1) download(files[0].name, files[0].data, 'application/json');
    else { const d = new Date(); download(`lorebooks-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.zip`, makeZip(files), 'application/zip'); }
    A.toast('success', files.length === 1 ? 'Лорбук выгружен' : `Выгружено: ${files.length} одним .zip`, '✦ Лорбуки', { timeOut: 2000 });
}

async function importBooks(files) {
    const W = await WI();
    if (!W?.importWorldInfo) { A.toast('warning', 'Эта версия таверны не даёт импортировать лорбуки расширениям', '✦ Лорбуки'); return; }
    let n = 0;
    for (const f of files) { try { const r = await W.importWorldInfo(f); if (r !== false) n++; } catch (e) { A.toast('warning', `«${esc(f.name)}»: ${esc(String(e?.message || e))}`, '✦ Лорбуки'); } }
    await reloadNames();
    winRender();
    if (n > 1) A.toast('success', `Импортировано: ${n}`, '✦ Лорбуки', { timeOut: 2000 });
}

async function setGlobal(n, state) {
    if (n.includes(',')) return false;
    await A.ctx().executeSlashCommandsWithOptions?.(`/world state=${state} silent=true ${n}`);
    return true;
}

// ───────────── клики ─────────────

function showEntry(e, extra = {}) {
    ui.entry = { uid: e.uid, e, sig: entrySig(e), more: false, gcOpen: false, ...extra };
    openSide({ title: `${icon('pencil')} ${esc(A.cut(e.comment || 'Запись', 40))}`, html: entryHtml, onClose: () => { ui.entry = null; if (winOpen('books')) winRender(); } });
    winRender();
}

async function saveEntry(force = false) {
    const d = ui.entry;
    const W = await WI();
    if (!d || !W) return;
    const patch = readEntry(sideBox(), d.e);
    if (!Object.keys(patch).length && !force) { A.toast('info', 'Ничего не менялось', '✦ Лорбуки', { timeOut: 1500 }); return; }
    const r = await commitEntry(W, ui.book, d.uid, patch, { baseSig: d.sig, force });
    if (r.conflict) { d.conflict = r.conflict; sideRender(); return; }
    ui.data = r.data;
    A.toast('success', 'Сохранено', '✦ Лорбуки', { timeOut: 1500 });
    showEntry(r.data.entries[d.uid], { more: d.more, gcOpen: d.gcOpen });
}

async function click(act, el) {
    const c = cfg();
    const save = () => A.saveSettings();
    switch (act) {
        case 'lb-view': c.view = c.view === 'grid' ? 'list' : 'grid'; save(); winRender(); return;
        case 'lb-virt': ui.virt = el.dataset.v || ''; if (ui.virt === 'chat' && !ui.chatTok) chatTokens().then(() => winRender()).catch(() => null); winRender(); return;
        case 'lb-tagf': ui.tag = ui.tag === el.dataset.v ? '' : el.dataset.v; winRender(); return;
        case 'lb-chattok': await A.withBusy(el, () => chatTokens(), 'Считаю…'); winRender(); return;
        case 'lb-multi': ui.multi = !ui.multi; if (!ui.multi) ui.sel.clear(); winRender(); return;
        case 'lb-pick': { const n = el.dataset.name; if (ui.sel.has(n)) ui.sel.delete(n); else ui.sel.add(n); winRender(); return; }
        case 'lb-bulk-all': winBox()?.querySelectorAll('[data-act="lb-pick"]').forEach(b => ui.sel.add(b.dataset.name)); winRender(); return;
        case 'lb-qglob': {
            const n = el.dataset.name;
            try { await setGlobal(n, ui.global.includes(n) ? 'off' : 'on'); } catch (e) { A.toast('warning', esc(String(e?.message || e)), '✦ Лорбуки'); }
            await reloadNames(); winRender();
            return;
        }
        case 'lb-bulk-glob': {
            const want = el.dataset.v === 'on' ? 'on' : 'off';
            await A.withBusy(el, async () => { for (const n of ui.sel) { try { await setGlobal(n, want); } catch { /* */ } } }, 'Переключаю…');
            await reloadNames(); winRender();
            return;
        }
        case 'lb-bulk-tag': {
            const t = (await askText('Тег для выбранных', ui.tag || '')).replace(/^#/, '').trim().slice(0, 30);
            if (!t) return;
            for (const n of ui.sel) c.tags[n] = [...new Set([...bookTags(c, n), t])];
            save(); winRender();
            return;
        }
        case 'lb-bulk-export': await A.withBusy(el, () => exportBooks([...ui.sel]), 'Собираю…'); return;
        case 'lb-bulk-del': {
            if (!ui.sel.size || !sure(el, `Удалить ${ui.sel.size} ${A.plural(ui.sel.size, 'лорбук', 'лорбука', 'лорбуков')} совсем?`)) return;
            const W = await WI();
            if (!W) return;
            await A.withBusy(el, async () => {
                // перед удалением — копия всех выбранных одним файлом: удалённое можно вернуть импортом
                await exportBooks([...ui.sel]);
                for (const n of ui.sel) { try { await W.deleteWorldInfo(n); delete c.at[n]; delete c.tags[n]; delete c.covers[n]; } catch (e) { A.toast('warning', `«${esc(n)}»: ${esc(String(e?.message || e))}`, '✦ Лорбуки'); } }
            }, 'Удаляю…');
            ui.sel.clear(); save();
            await reloadNames(); winRender();
            return;
        }
        case 'lb-tag-add': {
            const t = (await askText('Тег', '')).replace(/^#/, '').trim().slice(0, 30);
            if (!t) return;
            c.tags[ui.book] = [...new Set([...bookTags(c, ui.book), t])];
            save(); winRender();
            return;
        }
        case 'lb-tag-del': { c.tags[ui.book] = bookTags(c, ui.book).filter(t => t !== el.dataset.v); if (!c.tags[ui.book].length) delete c.tags[ui.book]; save(); winRender(); return; }
        case 'lb-cover-del': delete c.covers[ui.book]; save(); winRender(); return;
        case 'lb-stats': await showStats(ui.book); return;
        case 'lb-export': await A.withBusy(el, () => exportBooks([ui.book]), 'Выгружаю…'); return;
        case 'lb-heavy': {
            if (ui.book !== el.dataset.name) await openBook(el.dataset.name);
            const e = ui.data?.entries?.[el.dataset.uid];
            if (e) showEntry(e);
            return;
        }
        case 'lb-folder': ui.folder = el.dataset.id || ''; winRender(); return;
        case 'lb-back': ui.book = ''; ui.data = null; closeSide(); await reloadNames(); winRender(); return;
        case 'lb-open': await openBook(el.dataset.name); return;
        case 'lb-fnew': {
            const name = (await askText('Название папки')).slice(0, 60);
            if (!name) return;
            c.folders.push({ id: `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name, parent: ui.folder || '' });
            save(); winRender();
            return;
        }
        case 'lb-fren': {
            const f = c.folders.find(x => x.id === el.dataset.id);
            if (!f) return;
            const name = (await askText('Название папки', f.name)).slice(0, 60);
            if (name) { f.name = name; save(); winRender(); }
            return;
        }
        case 'lb-fdel': {
            const f = c.folders.find(x => x.id === el.dataset.id);
            if (!f || !sure(el, 'Убрать папку?')) return;
            // книги и вложенные папки — на уровень выше
            for (const [n, id] of Object.entries(c.at)) if (id === f.id) { if (f.parent) c.at[n] = f.parent; else delete c.at[n]; }
            for (const x of c.folders) if (x.parent === f.id) x.parent = f.parent || '';
            c.folders = c.folders.filter(x => x !== f);
            ui.folder = f.parent || '';
            save(); winRender();
            return;
        }
        case 'lb-sug': {
            const g = suggestFolders(ui.names).find(x => x.name === el.dataset.name);
            if (!g) return;
            const f = { id: `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: g.name, parent: '' };
            c.folders.push(f);
            for (const n of g.books) c.at[n] = f.id;
            save(); winRender();
            return;
        }
        case 'lb-new': {
            const W = await WI();
            const name = await askText('Название лорбука');
            if (!W || !name) return;
            if (ui.names.includes(name)) { A.toast('info', 'Лорбук с таким названием уже есть', '✦ Лорбуки'); return; }
            await W.createNewWorldInfo(name);
            if (ui.folder) { c.at[name] = ui.folder; save(); }
            await reloadNames();
            await openBook(name);
            return;
        }
        case 'lb-filter': ui.filter = el.dataset.v; winRender(); return;
        case 'lb-reload': await openBook(ui.book); A.toast('success', 'Взято с сервера', '✦ Лорбуки', { timeOut: 1200 }); return;
        case 'lb-global': {
            const n = ui.book;
            try { await A.ctx().executeSlashCommandsWithOptions?.(`/world state=toggle silent=true ${n}`); } catch (e) { A.toast('warning', esc(String(e?.message || e)), '✦ Лорбуки'); }
            await reloadNames(); winRender();
            return;
        }
        case 'lb-del': {
            if (!sure(el, 'Удалить лорбук совсем? (копия скачается)')) return;
            const W = await WI();
            const n = ui.book;
            if (!W) return;
            try { await exportBooks([n]); } catch { /* копия — по возможности */ }
            await W.deleteWorldInfo(n);
            delete c.at[n]; delete c.tags[n]; delete c.covers[n]; save();
            ui.book = ''; ui.data = null; closeSide();
            await reloadNames(); winRender();
            A.toast('success', `«${esc(n)}» удалён`, '✦ Лорбуки');
            return;
        }
        case 'lb-edit': { const e = ui.data?.entries?.[el.dataset.uid]; if (e) showEntry(e); return; }
        case 'lb-strat': {
            const box = sideBox();
            const h = box.querySelector('[data-in="lb-strat"]');
            if (h) h.value = el.dataset.v;
            el.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el));
            return;
        }
        case 'lb-more': if (ui.entry) ui.entry.more = !el.parentElement.open; return;
        case 'lb-gcmore': if (ui.entry) ui.entry.gcOpen = !el.parentElement.open; return;
        case 'lb-save': await A.withBusy(el, () => saveEntry(false), 'Сохраняю…'); return;
        case 'lb-mine': await A.withBusy(el, () => saveEntry(true), 'Сохраняю…'); return;
        case 'lb-theirs': { const d = ui.entry; if (d?.conflict) { ui.data = await fresh(ui.book); const e = ui.data.entries[d.uid]; if (e) showEntry(e); else { closeSide(); winRender(); } } return; }
        case 'lb-enew': {
            const W = await WI();
            if (!W) return;
            const data = await fresh(ui.book);
            const e = W.createWorldInfoEntry(ui.book, data);
            if (!e) throw new Error('таверна не выдала номер новой записи');
            e.comment = 'Новая запись';
            await W.saveWorldInfo(ui.book, data, true);
            try { W.reloadEditor?.(ui.book); } catch { /* */ }
            ui.data = data; ui.counts[ui.book] = Object.keys(data.entries).length;
            showEntry(data.entries[e.uid]);
            return;
        }
        case 'lb-dup': {
            const W = await WI();
            const d = ui.entry;
            if (!W || !d) return;
            const data = await fresh(ui.book);
            const src = data.entries[d.uid];
            if (!src) throw new Error('этой записи на сервере уже нет');
            const copy = W.duplicateWorldInfoEntry ? W.duplicateWorldInfoEntry(data, d.uid) : null;
            if (!copy) throw new Error('таверна не смогла сделать копию');
            copy.comment = `${src.comment || 'Запись'} (копия)`;
            await W.saveWorldInfo(ui.book, data, true);
            try { W.reloadEditor?.(ui.book); } catch { /* */ }
            ui.data = data; ui.counts[ui.book] = Object.keys(data.entries).length;
            showEntry(data.entries[copy.uid]);
            return;
        }
        case 'lb-edel': {
            const d = ui.entry;
            if (!d || !sure(el, 'Удалить запись?')) return;
            const W = await WI();
            if (!W) return;
            const r = await commitEntry(W, ui.book, d.uid, null, { del: true });
            ui.data = r.data; ui.counts[ui.book] = Object.keys(r.data.entries).length;
            closeSide(); winRender();
            return;
        }
        default: return;
    }
}

function change(el) {
    const k = el?.dataset?.in;
    if (!k || !k.startsWith('lb-')) return false;
    if (k === 'lb-move') { const c = cfg(); if (el.value) c.at[ui.book] = el.value; else delete c.at[ui.book]; A.saveSettings(); return true; }
    if (k === 'lb-bulk-move') {
        const c = cfg();
        const v = el.value;
        if (!v) return true;
        for (const n of ui.sel) { if (v === '__root') delete c.at[n]; else c.at[n] = v; }
        A.saveSettings(); winRender();
        A.toast('success', 'Разложила по папке', '✦ Лорбуки', { timeOut: 1400 });
        return true;
    }
    if (k === 'lb-import') { const files = [...(el.files || [])]; el.value = ''; if (files.length) importBooks(files).catch(e => A.toast('warning', esc(String(e?.message || e)), '✦ Лорбуки')); return true; }
    if (k === 'lb-cover') {
        const f = el.files?.[0];
        el.value = '';
        if (!f) return true;
        (async () => {
            try {
                const path = await A.uploadImage(await A.fileToJpeg(f, 700), 'life_lbcover');
                cfg().covers[ui.book] = path; A.saveSettings(); winRender();
            } catch (e) { A.toast('warning', `Обложка не загрузилась: ${esc(String(e?.message || e))}`, '✦ Лорбуки'); }
        })();
        return true;
    }
    if (k === 'lb-on') {
        const uid = el.dataset.uid;
        const want = !el.checked;
        (async () => {
            const W = await WI();
            try {
                const r = await commitEntry(W, ui.book, uid, { disable: want });
                ui.data = r.data;
                if (ui.entry?.uid === Number(uid) || String(ui.entry?.uid) === String(uid)) showEntry(r.data.entries[uid], { more: ui.entry.more, gcOpen: ui.entry.gcOpen }); else winRender();
            } catch (e) { el.checked = !el.checked; A.toast('error', `Не сохранилось: ${esc(String(e?.message || e))}`, '✦ Лорбуки'); }
        })();
        return true;
    }
    return false;
}

let qTimer = null;
function input(el) {
    const k = el?.dataset?.in;
    if (k === 'lb-q' || k === 'lb-eq') {
        if (k === 'lb-q') ui.q = el.value; else ui.eq = el.value;
        clearTimeout(qTimer);
        // перерисовать список, не теряя фокус в поле поиска
        qTimer = setTimeout(() => { const pos = el.selectionStart; winRender(); const again = winBox()?.querySelector(`[data-in="${k}"]`); if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch { /* */ } } }, 220);
        return true;
    }
    if (k === 'lb-content') { const out = sideBox()?.querySelector('[data-out="lb-len"]'); if (out) out.textContent = `${el.value.length} зн.`; return true; }
    return false;
}

/** Открыть библиотеку; book — сразу книгу, uid — сразу запись. */
export async function openBooks({ book = '', uid = null } = {}) {
    ui.book = ''; ui.data = null; ui.q = ''; ui.entry = null; ui.multi = false; ui.sel.clear(); ui.chatTok = null; ui.stats = {};
    openWin({ id: 'books', title: `${icon('book')} Лорбуки`, html: mainHtml });
    const W = await reloadNames();
    winRender();
    if (W && book && ui.names.includes(book)) {
        await openBook(book);
        const e = uid !== null ? ui.data?.entries?.[uid] : null;
        if (e) showEntry(e);
    }
}
