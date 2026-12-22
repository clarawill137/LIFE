// 📚 Запомнить в лорбук (1.6) — по мотивам «Запомнить в лорбук» TavernOS HUD (alewwi), код свой; см. NOTICE-HUD.md.
// Её выбор 15.12 — п. 21. Секрет, факт, человека, кусок поста — одной кнопкой записью в лорбук; текст и ключи можно
// дать написать модели по сцене. Книга берётся с сервера заново перед записью (как в «Лорбуках» Life) — чужие
// правки не затираются. Входы: секрет (Связи → Секреты, лист секрета), выделенный кусок поста («📚 в лорбук»),
// карточка человека, «Спросить» (ассистент), любой модуль — A.loreWrite({ title, text, keys, src }).

import { postsText } from './reply.js';
let A = null;
export function initLoreWrite(api) { A = api; }
const esc = (v) => A.esc(v);
const str = (v, n = 4000) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const arr = (v) => (Array.isArray(v) ? v : []);

function cfg() {
    const s = A.settings();
    if (!s.lorewrite || typeof s.lorewrite !== 'object') s.lorewrite = {};
    return s.lorewrite;
}
async function WI() {
    for (const p of ['/scripts/world-info.js', '../../../world-info.js']) { try { const m = await import(p); if (m?.loadWorldInfo) return m; } catch { /* следующий путь */ } }
    return null;
}
const headers = () => { try { return A.ctx().getRequestHeaders(); } catch { return { 'Content-Type': 'application/json' }; } };
async function fresh(name) {
    const r = await fetch('/api/worldinfo/get', { method: 'POST', headers: headers(), body: JSON.stringify({ name }), cache: 'no-cache' });
    if (!r.ok) throw new Error(`сервер не отдал лорбук «${name}» (${r.status})`);
    const data = await r.json();
    if (!data || typeof data !== 'object' || !data.entries || typeof data.entries !== 'object') throw new Error(`лорбук «${name}» пришёл пустым — не пишу поверх`);
    return data;
}

/** Книга по умолчанию: последняя, куда писала; иначе книга чата; иначе первая. */
function defaultBook(names) {
    const c = cfg();
    if (c.last && names.includes(c.last)) return c.last;
    try { const cb = A.ctx().chatMetadata?.world_info; if (cb && names.includes(cb)) return cb; } catch { /* */ }
    return names[0] || '';
}

let draft = null;

/** Открыть лист записи. seed: { title, text, keys, src }. */
export async function loreWrite(seed = {}) {
    const W = await WI();
    if (!W) { A.toast('warning', 'Таверна не отдала модуль лорбуков', '📚 В лорбук'); return; }
    const names = [...(W.world_names || [])].sort((a, b) => a.localeCompare(b, 'ru'));
    if (!names.length) { A.toast('warning', 'Лорбуков нет — заведи хоть один в таверне', '📚 В лорбук'); return; }
    draft = { title: str(seed.title, 120), text: str(seed.text, 6000), keys: arr(seed.keys).map(k => str(k, 40)).filter(Boolean), src: str(seed.src, 30), book: seed.book && names.includes(seed.book) ? seed.book : defaultBook(names), onSaved: typeof seed.onSaved === 'function' ? seed.onSaved : null };
    sheet(names);
}

function sheet(names) {
    const d = draft;
    A.openSheet(`${A.icon('book')} В лорбук${d.src ? ` · ${esc(d.src)}` : ''}`, `
        <div class="lf-field"><label>Лорбук</label><select data-in="lw-book">${names.map(n => `<option value="${esc(n)}"${n === d.book ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
        <div class="lf-field"><label>Название записи</label><input type="text" data-in="lw-title" value="${esc(d.title)}" placeholder="Кафе «Ржавый якорь»"></div>
        <div class="lf-field"><label>Ключи <small>(через запятую — по ним запись срабатывает)</small></label><input type="text" data-in="lw-keys" value="${esc(d.keys.join(', '))}" placeholder="якорь, кафе на пирсе"></div>
        <div class="lf-field"><label>Текст</label><textarea rows="7" data-in="lw-text" placeholder="что модель должна помнить">${esc(d.text)}</textarea></div>
        <div class="lf-actions"><button class="lf-btn" data-act="lwr-ai">${A.icon('sparkles')} Пусть модель напишет по сцене</button></div>
        <details class="lf-lw-more"><summary>Тонкие настройки</summary>
            <label class="lf-switch"><input type="checkbox" data-in="lw-const"${d.constant ? ' checked' : ''}><span></span>Всегда в промпте (без ключей)</label>
            <div class="lf-field"><label>Куда вставлять</label><select data-in="lw-pos">${[[0, 'перед карточкой'], [1, 'после карточки'], [4, 'в чат на глубину']].map(([v, l]) => `<option value="${v}"${Number(d.pos ?? 1) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
            <div class="lf-field"><label>Глубина <small>(для «в чат»)</small></label><input type="number" min="0" max="99" data-in="lw-depth" value="${esc(d.depth ?? 4)}"></div>
            <div class="lf-field"><label>Порядок</label><input type="number" min="0" max="1000" data-in="lw-order" value="${esc(d.order ?? 100)}"></div>
            <div class="lf-field"><label>Шанс срабатывания, %</label><input type="number" min="1" max="100" data-in="lw-prob" value="${esc(d.prob ?? 100)}"></div>
        </details>
        <button class="lf-btn primary serif full big" data-act="lwr-save">${A.icon('check')} Записать</button>
        <div class="lf-hint">Книга берётся с сервера заново перед записью — чужие правки не затираются. Потом запись правится в «Лорбуках» Life.</div>`);
}

function readSheet(box) {
    const d = draft || {};
    const v = (k) => box.querySelector(`[data-in="${k}"]`);
    d.book = v('lw-book')?.value || d.book;
    d.title = str(v('lw-title')?.value, 120);
    d.keys = String(v('lw-keys')?.value || '').split(/[,;]/).map(x => x.trim()).filter(Boolean).slice(0, 20);
    d.text = str(v('lw-text')?.value, 8000);
    d.constant = !!v('lw-const')?.checked;
    d.pos = Number(v('lw-pos')?.value ?? 1);
    d.depth = Math.max(0, Math.min(99, Number(v('lw-depth')?.value) || 4));
    d.order = Math.max(0, Math.min(1000, Number(v('lw-order')?.value) || 100));
    d.prob = Math.max(1, Math.min(100, Number(v('lw-prob')?.value) || 100));
    return d;
}

/** Модель пишет запись по сцене: название, ключи, текст в 2–6 предложений — только из того, что было. */
async function aiFill(box) {
    const d = readSheet(box);
    const chat = A.chatArr();
    const posts = [];
    for (let i = chat.length - 1; i >= 0 && posts.length < 6; i--) if (A.isPost(chat[i])) posts.unshift({ n: chat[i].name, t: A.plainText(chat[i].mes) });
    let days = '';
    try { days = A.daysBrief?.() || ''; } catch { /* */ }
    const sys = 'Ты пишешь запись лорбука (World Info) для ролевой истории на русском: короткую, фактическую, в третьем лице, без воды и без пересказа сцены. Только то, что следует из данного; не выдумывай. Ответ — строго JSON: {"title":"название записи","keys":["3-6 ключевых слов или имён, по которым запись должна срабатывать"],"text":"2-6 предложений: что это, кто, где, чем важно, что знают и чего нет"}';
    const usr = `Что записать: ${d.title ? `«${d.title}». ` : ''}${d.text || '—'}${days ? `\n\nПоследние дни:\n${A.cut(days, 2500)}` : ''}\n\nПоследние посты:\n${postsText(posts, 45000)}`;
    const j = await A.askJson([{ role: 'system', content: sys }, { role: 'user', content: usr }], 1200, { check: (x) => !!str(x?.text), what: 'В лорбук' });
    d.title = str(j.title, 120) || d.title;
    d.keys = arr(j.keys).map(k => str(k, 40)).filter(Boolean).slice(0, 8);
    d.text = str(j.text, 6000) || d.text;
}

async function save(box) {
    const d = readSheet(box);
    if (!d.text) { A.toast('warning', 'Пустой текст — нечего записать', '📚 В лорбук'); return false; }
    const { book, uid } = await loreCreate(d);
    A.toast('success', `Записано в «${esc(book)}»`, '📚 В лорбук', { timeOut: 3500, onclick: () => { try { A.openBooks?.({ book, uid }); } catch { /* */ } } });
    try { draft?.onSaved?.({ book, uid }); } catch { /* */ }
    return true;
}

/** Записать без листа (ассистент, «Придумай НПС и запиши»): { book?, title, keys, text, constant, pos, depth, order, prob } → { book, uid }. */
export async function loreCreate(d) {
    const W = await WI();
    if (!W) throw new Error('таверна не отдала модуль лорбуков');
    const names = [...(W.world_names || [])];
    const book = d.book && names.includes(d.book) ? d.book : defaultBook(names);
    if (!book) throw new Error('лорбуков нет — заведи хоть один в таверне');
    const data = await fresh(book);
    const e = W.createWorldInfoEntry(book, data);
    if (!e) throw new Error('таверна не выдала номер новой записи');
    e.comment = str(d.title, 120) || A.cut(str(d.text), 50);
    e.key = arr(d.keys).map(k => str(k, 40)).filter(Boolean);
    e.content = str(d.text, 6000);
    e.constant = !!d.constant;
    e.position = Number.isFinite(d.pos) ? d.pos : 0;
    if (e.position === 4) e.depth = Number.isFinite(d.depth) ? d.depth : 4;
    e.order = Number.isFinite(d.order) ? d.order : 100;
    e.probability = Number.isFinite(d.prob) ? d.prob : 100;
    e.useProbability = e.probability < 100;
    await W.saveWorldInfo(book, data, true);
    try { W.reloadEditor?.(book); } catch { /* */ }
    cfg().last = book;
    A.saveSettings();
    return { book, uid: e.uid };
}

/** Отменить запись (ассистент: «↶ отменить»). */
export async function loreDelete(book, uid) {
    const W = await WI();
    const data = await fresh(book);
    if (!data.entries[uid]) return false;
    delete data.entries[uid];
    try { W.deleteWIOriginalDataValue?.(data, uid); } catch { /* */ }
    await W.saveWorldInfo(book, data, true);
    try { W.reloadEditor?.(book); } catch { /* */ }
    return true;
}

/** Имена лорбуков (для ассистента). */
export async function loreBooks() { const W = await WI(); return [...(W?.world_names || [])]; }

export async function loreClick(act, el) {
    if (!act.startsWith('lwr-')) return false;
    const box = el.closest('.lf-sheet') || document;
    if (act === 'lwr-ai') { await A.withBusy(el, () => aiFill(box), 'Пишу…'); const names = [...((await WI())?.world_names || [])].sort((a, b) => a.localeCompare(b, 'ru')); sheet(names); return true; }
    if (act === 'lwr-save') { const ok = await A.withBusy(el, () => save(box), 'Записываю…'); if (ok) A.closeSheet(); return true; }
    return true;
}

/** Плашка выделения в посте: «📚 в лорбук». */
export const lorePill = (sel) => (sel?.t && sel.t.length >= 12 ? '<button data-vx="lore">📚 в лорбук</button>' : '');
export function lorePillAct(id, sel) { if (id === 'lore') loreWrite({ text: sel.t, src: 'из поста' }); }
