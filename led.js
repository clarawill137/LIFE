// Что вело ответ и «пост правлен — перечитать?» (0.88; идеи — Stored guidance у Marinara Engine и сверка правок
// у LumiMind; код свой).
//  • Перед генерацией Life запоминает, что было взведено на этот ответ (конец промпта: Пульт, тон, твист, накал,
//    причина реролла, ружьё, «каждый за себя», правила сцены, «Не пропусти», шанс, твои команды) и какие разделы
//    были в заметке. В «Что записал пост» у ответа — раздел «🧭 Что вело ответ»: видно, почему он такой.
//  • Правила пост руками — Летописец помнит старый текст (раны, вещи, кто что знает — по нему). Под постом чип
//    «↻ перечитать»: тап — Летописец перечитает пост заново; ✕ — оставить как есть.

import { postHash, postSame } from './hudkit.js';

let A = null;
let pending = null;   // { type, list, note, at } — снимок до ответа, ждёт MESSAGE_RECEIVED
const rerunning = new Map();   // пост → когда попросили перечитать (пока Летописец читает — чип не возвращать)
export function initLed(api) {
    A = api;
    try {
        const { eventSource, eventTypes: E } = A.ctx();
        if (eventSource && E?.MESSAGE_RECEIVED) eventSource.on(E.MESSAGE_RECEIVED, (id) => { try { ledReceived(Number(id)); } catch (e) { console.warn('[Life] что вело ответ', e); } });
        if (eventSource && E?.CHAT_CHANGED) eventSource.on(E.CHAT_CHANGED, () => { pending = null; });
    } catch { /* без таверны (тесты) */ }
}

const esc = (v) => A.esc(v);
function M() {
    const cm = A.chatMeta();
    if (!cm.led || typeof cm.led !== 'object') cm.led = {};
    if (!cm.led.m || typeof cm.led.m !== 'object') cm.led.m = {};
    if (!cm.led.skip || typeof cm.led.skip !== 'object') cm.led.skip = {};
    return cm.led;
}
const keyOf = (i) => { const m = A.chatArr()[i]; return m ? `${i}:${m.swipe_id ?? 0}` : ''; };

/** Конец промпта (режимы и «на один ответ») → разделы [[подпись, текст]]: каждый блок Life начинается с «[» или «◆». */
export function ledParse(modes) {
    const out = [];
    let cur = null;
    for (const raw of String(modes || '').split('\n')) {
        const line = raw.trim();
        if (!line) continue;
        if (/^[[◆]/.test(line) || !cur) { cur = { text: line }; out.push(cur); } else cur.text += ` ${line}`;
    }
    return out.map(({ text }) => {
        const t = text.replace(/^[[◆]\s*/, '').replace(/\]\s*$/, '').replace(/\s+/g, ' ').trim();
        const m = t.match(/^([^:—.[\]]{2,48}?)\s*(?::|—|\.\s)\s*(.*)$/);
        return m ? [m[1].trim(), m[2].trim()] : ['', t];
    }).filter(([l, t]) => l || t).slice(0, 20);
}

const NUTRO = /\[ГЛАВНОЕ В ЭТОМ ОТВЕТЕ[\s\S]*?Потом пиши\.\]/;
/** Перехват (consume): что вело этот ответ. modes — конец промпта; named — разделы заметки [{ label }]. */
export function ledCapture(type, modes, named = []) {
    if (!A?.hasChat?.() || ['quiet', 'impersonate', 'continue'].includes(type)) return;
    // 1.10: «Нутро» — одной строкой (что внутри сейчас), а не шестью кусками; разделов заметки — до 48: на 24-м обрезалось,
    // и Мозга в «Что вело ответ» не было видно, хотя в модель он уходил
    const nut = String(modes || '').match(NUTRO)?.[0] || '';
    const list = ledParse(nut ? String(modes).replace(NUTRO, '') : modes).map(([l, t]) => [l, A.cut(t, 260)]);
    if (nut) list.push(['🫀 Нутро', A.cut((nut.match(/◆ СЕЙЧАС В [^\n]*/)?.[0] || '').replace(/^◆ СЕЙЧАС В \S+\s*/, '').replace(/ Всё это идёт в мысли[\s\S]*$/, '') || 'мысли, Пульт и образец', 260)]);
    pending = { type, list, note: named.map(x => x?.label).filter(Boolean).slice(0, 48), at: Date.now() };
}

function ledReceived(i) {
    if (!pending || Date.now() - pending.at > 15 * 60e3) { pending = null; return; }
    const m = A.chatArr()[i];
    if (!m || m.is_user || m.is_system) return;
    const st = M();
    st.m[keyOf(i)] = { at: pending.at, type: pending.type, list: pending.list, note: pending.note };
    pending = null;
    const keys = Object.keys(st.m).sort((a, b) => parseInt(a) - parseInt(b));
    for (const k of keys.slice(0, Math.max(0, keys.length - 80))) delete st.m[k];
    A.saveMeta();
}

/** «Что записал пост»: раздел «Что вело ответ». */
export function ledRecs(i) {
    const m = A.chatArr()[i];
    if (!m || m.is_user) return [];
    const rec = M().m[keyOf(i)];
    if (!rec) return [];
    const rows = rec.list.map(([l, t], k) => ({ id: `led${k}`, g: 'Что вело ответ', icon: 'flag', t: l ? `${l}: ${t}` : t }));
    if (!rows.length) rows.push({ id: 'led-none', g: 'Что вело ответ', icon: 'flag', t: 'ничего не было взведено — модель шла сама по заметке и истории' });
    if (rec.note?.length) rows.push({ id: 'led-note', g: 'Что вело ответ', icon: 'flag', t: `в заметке Life: ${rec.note.join(', ')}` });
    if (rec.type && rec.type !== 'normal') rows.unshift({ id: 'led-type', g: 'Что вело ответ', icon: 'flag', t: { swipe: 'это свайп — новая попытка ответа', regenerate: 'это перегенерация' }[rec.type] || `генерация: ${rec.type}` });
    return rows;
}

// ───────────── правка поста → перечитать ─────────────

/** Летописец помнит этот пост, но по старому тексту (правила руками). */
export function ledStale(i) {
    try {
        const m = A.chatArr()[i];
        if (!m || m.is_user || m.is_system || (A.chronFresh || A.chronOf)(i)) return false;
        const sw = m.swipe_id ?? 0;
        const pre = `${i}:${sw}:`;
        const st = A.chatMeta().chron || {};
        if (!Object.keys(st).some(k => k.startsWith(pre))) return false;
        if (Date.now() - (rerunning.get(keyOf(i)) || 0) < 90e3) return false;
        return !postSame(A, M().skip[keyOf(i)], m.mes);
    } catch { return false; }
}

export function paintLed(el, id) {
    const old = el.querySelector(':scope .lf-led');
    if (!ledStale(id)) { old?.remove(); return; }
    if (old) return;
    const host = el.querySelector('.mes_block') || el;
    const tmp = document.createElement('div');
    tmp.innerHTML = `<div class="lf-led lf-own"><button class="main" data-act="ld-rerun" data-mes="${id}">↻ пост правлен — Летописец помнит старый текст · перечитать</button><button data-act="ld-skip" data-mes="${id}" title="оставить как есть">✕</button></div>`;
    const anchor = host.querySelector(':scope > .mes_text');
    if (anchor) anchor.after(tmp.firstElementChild); else host.append(tmp.firstElementChild);
}

export function ledClick(act, el) {
    if (!act.startsWith('ld-')) return false;
    const i = Number(el.dataset.mes);
    const m = A.chatArr()[i];
    if (!m) return true;
    if (act === 'ld-rerun') { rerunning.set(keyOf(i), Date.now()); try { A.rerun?.(i); A.toast('info', 'Летописец перечитывает пост…', '✦ Life', { timeOut: 2000 }); } catch (e) { console.warn('[Life] перечитать', e); } }
    // 1.11: «оставить» — запись и правда остаётся за постом (раньше чип пропадал, а запись так и лежала ничьей)
    if (act === 'ld-skip') { M().skip[keyOf(i)] = postHash(A, m.mes); try { A.chronAdopt?.(i); } catch { /* */ } A.saveMeta(); A.updatePrompt?.(); }
    el.closest('.lf-led')?.remove();
    A.paintSoon?.();
    return true;
}
