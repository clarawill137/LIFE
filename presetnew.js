// 📦 Пресет на сервере новее (1.9, 22.12.2026). Таверна держит включённый пресет копией в настройках: файл на сервере
// поменялся (st-sync привёз правку) — а в чат уходит старое, пока не перевыберешь пресет в списке. Легко забыть, и кажется,
// что правка не сработала. При загрузке сверяю файл с копией и предлагаю подхватить — по блокам:
//  · берётся только текст поменявшихся и новых блоков; что включено, порядок и её остальные правки остаются;
//  · отпечатки файла помню (settings.presetSeen): блок, который на сервере НЕ менялся, а у неё другой, — её правка, молчу;
//    поменялось и там, и тут — показываю, но галочку сама не ставлю.
// Чистые функции (presetDiff, presetTake, presetSig) гоняются в node.

let A = null;
export function initPresetNew(api) {
    A = api;
    const { eventSource, eventTypes: E } = A.ctx();
    const go = () => setTimeout(() => { presetCheck().catch(e => console.warn('[Life] пресет', e)); }, 6000);
    if (E.APP_READY) eventSource.on(E.APP_READY, go); else go();
}

const flat = (t) => String(t ?? '').replace(/\r\n/g, '\n').trim();
const copy = (x) => JSON.parse(JSON.stringify(x));
function hash(t) { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); }
/** Отпечаток блока: текст, имя и куда встаёт. */
export const presetSig = (p) => hash([flat(p?.content), flat(p?.name), p?.role || '', p?.injection_position ?? '', p?.injection_position ? p?.injection_depth ?? '' : ''].join('\u0001'));

/** Чем файл отличается от включённой копии. seen — отпечатки файла с прошлого раза (null — первый раз). */
export function presetDiff(file, cur, seen = null) {
    const mine = new Map((cur?.prompts || []).filter(Boolean).map(p => [p.identifier, p]));
    const out = [];
    for (const p of file?.prompts || []) {
        if (!p?.identifier || p.marker) continue;
        const h = presetSig(p), q = mine.get(p.identifier);
        if (q && presetSig(q) === h) continue;
        if (seen && seen[p.identifier] === h) continue;              // файл тот же, другое — у неё: её правка
        out.push({ id: p.identifier, name: flat(p.name) || p.identifier, kind: q ? 'edit' : 'new', was: q ? flat(q.content) : '', now: flat(p.content), both: !!(q && seen && seen[p.identifier] && presetSig(q) !== seen[p.identifier]) });
    }
    return out;
}
export const presetSeen = (file) => Object.fromEntries((file?.prompts || []).filter(p => p?.identifier && !p.marker).map(p => [p.identifier, presetSig(p)]));

/** Взять из файла блоки ids: старые — новым текстом на своём месте, новые — после того же соседа, что в файле. */
export function presetTake(file, cur, ids) {
    let n = 0;
    for (const p of file?.prompts || []) {
        if (!ids.includes(p?.identifier)) continue;
        const q = (cur.prompts || []).find(x => x?.identifier === p.identifier);
        if (q) { const on = q.enabled; Object.assign(q, copy(p)); if (on !== undefined) q.enabled = on; n++; continue; }
        cur.prompts.push(copy(p)); n++;
        for (const o of cur.prompt_order || []) {
            const src = (file.prompt_order || []).find(x => String(x.character_id) === String(o.character_id))?.order || [];
            const at = src.findIndex(e => e.identifier === p.identifier);
            if (at < 0 || !Array.isArray(o.order) || o.order.some(e => e.identifier === p.identifier)) continue;
            let k = -1;
            for (let j = at - 1; j >= 0 && k < 0; j--) k = o.order.findIndex(e => e.identifier === src[j].identifier);
            o.order.splice(k + 1, 0, copy(src[at]));
        }
    }
    return n;
}

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let asking = false;
export async function presetCheck({ manual = false } = {}) {
    const s = A.settings();
    if (asking || s.enabled === false || (!manual && s.presetNew === false)) return 0;
    const c = A.ctx();
    if (c.mainApi && c.mainApi !== 'openai') return 0;
    const O = await import('/scripts/openai.js');
    const cur = O.oai_settings, name = cur?.preset_settings_openai;
    const file = O.openai_settings?.[O.openai_setting_names?.[name]];
    if (!name || !file?.prompts?.length || !cur?.prompts?.length) return 0;
    if (!s.presetSeen || typeof s.presetSeen !== 'object') s.presetSeen = {};
    const seen = s.presetSeen[name] || null;
    const list = presetDiff(file, cur, seen);
    const remember = () => {
        s.presetSeen[name] = presetSeen(file);
        for (const k of Object.keys(s.presetSeen).slice(0, -6)) delete s.presetSeen[k];
        A.saveSettings();
    };
    if (!list.length) { if (JSON.stringify(seen) !== JSON.stringify(presetSeen(file))) remember(); return 0; }
    const say = `${list.length} ${A.plural(list.length, 'блок', 'блока', 'блоков')}`;
    if (!manual) { A.toast('info', `Пресет «${esc(name)}» на сервере новее: ${say}. Тапни — подхвачу, перевыбирать не надо.`, '📦 Пресет', { timeOut: 20000, extendedTimeOut: 8000, escapeHtml: false, onclick: () => { presetCheck({ manual: true }).catch(e => console.warn('[Life] пресет', e)); } }); return list.length; }
    asking = true;
    try {
        const box = document.createElement('div');
        box.className = 'lf-pnew';
        box.innerHTML = `<h3>📦 «${esc(name)}» на сервере новее</h3><p>Возьму только текст этих блоков. Что включено, порядок и остальные твои правки останутся.</p>
            ${seen ? '' : '<p>Сверяю впервые: блок, который ты правила сама, от серверного пока не отличу — если тут есть такой, сними с него галочку.</p>'}
            ${list.map((x, k) => `<div class="lf-pnew-r"><label><input type="checkbox" data-k="${k}"${x.both ? '' : ' checked'}><span><b>${esc(x.name)}</b> <small>${x.kind === 'new' ? 'новый' : x.both ? 'поменялся и там, и у тебя — твоё заменится' : 'поменялся'}</small></span></label>
                <details><summary>что внутри</summary>${x.was ? `<small>у тебя сейчас</small><pre>${esc(x.was)}</pre>` : ''}<small>на сервере</small><pre>${esc(x.now)}</pre></details></div>`).join('')}`;
        const r = await c.callGenericPopup(box, c.POPUP_TYPE?.CONFIRM ?? 2, '', { okButton: 'Подхватить', cancelButton: 'Оставить как у меня', allowVerticalScrolling: true, wide: true });
        if (r === null || r === undefined) return list.length;       // закрыла мимо — спрошу в другой раз
        if (r) {
            const ids = [...box.querySelectorAll('input[data-k]')].filter(i => i.checked).map(i => list[Number(i.dataset.k)].id);
            const n = presetTake(file, cur, ids);
            c.saveSettingsDebounced?.();
            try { O.promptManager?.render?.(false); } catch { /* список промтов закрыт */ }
            A.toast('success', n ? `Подхватила: ${n} ${A.plural(n, 'блок', 'блока', 'блоков')}` : 'Ничего не отмечено — оставила как было', '📦 Пресет', { timeOut: 3500 });
        }
        remember();
        return 0;
    } finally { asking = false; }
}
