// Чемоданчик (0.90; SunnyMemories «перенос записей между ветками», «Берём»): булавки «Держать в уме» и Свод —
// в соседнюю ветку (ветки «Свадьбы» — разные чаты, у каждого своя память Life). «🧳 С собой» кладёт в чемоданчик,
// в другой ветке — «Положить сюда». Живёт в этом браузере (localStorage), не в settings.json: свод тяжёлый.
// Здесь ничего не стирается: свод этой ветки уходит в журнал свода, булавки добавляются без дублей.

let A = null;
export function initSuitcase(api) { A = api; }

const KEY = 'life_suitcase_v1';
const esc = (v) => A.esc(v);
export function bagGet() { try { const v = JSON.parse(globalThis.localStorage?.getItem(KEY) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } }
function bagSet(v) {
    try { if (v) globalThis.localStorage.setItem(KEY, JSON.stringify(v)); else globalThis.localStorage.removeItem(KEY); return true; } catch (e) { console.warn('[Life] чемоданчик', e); return false; }
}
const chatId = () => { try { const c = A.ctx(); return String(c.chatId || c.getCurrentChatId?.() || ''); } catch { return ''; } };
const chatName = () => { try { const c = A.ctx(); return String(c.chatName || c.chatId || '').replace(/\.jsonl$/, '').slice(0, 60); } catch { return ''; } };

/** Положить в чемоданчик: what — 'holds' | 'codex'. */
export function bagPut(what, data) {
    const bag = bagGet() || {};
    if (bag.from && bag.from !== chatId()) for (const k of ['holds', 'codex']) delete bag[k];   // из другой ветки — начать заново
    bag.from = chatId(); bag.name = chatName(); bag.at = Date.now();
    bag[what] = data;
    const ok = bagSet(bag);
    A.toast(ok ? 'info' : 'warning', ok ? 'Открой соседнюю ветку — там «Положить сюда»' : 'Браузер не дал сохранить — места нет?', '🧳 Чемоданчик', { timeOut: 4500 });
    return ok;
}
/** Плашка в соседней ветке (where — 'holds' | 'codex'; пусто — всё). */
export function bagHtml(where = '') {
    if (!A?.hasChat?.()) return '';
    const bag = bagGet();
    if (!bag || !bag.from || bag.from === chatId()) return '';
    const parts = [];
    if ((!where || where === 'holds') && Array.isArray(bag.holds) && bag.holds.length) parts.push(`булавок: ${bag.holds.length}`);
    if ((!where || where === 'codex') && bag.codex?.sum) parts.push(`свод (${esc(bag.codex.at || '')})`);
    if (!parts.length) return '';
    return `<div class="lf-bag">🧳 <span>Из ветки «${esc(bag.name || '…')}»: ${parts.join(', ')}</span><button class="lf-chip" data-act="bag-in" data-v="${where}">Положить сюда</button><button class="lf-chip x" data-act="bag-out" data-v="${where}">Выложить</button></div>`;
}
export async function bagClick(act, el) {
    if (!act.startsWith('bag-')) return false;
    const where = el?.dataset?.v || '';
    const bag = bagGet();
    if (!bag) { A.render(); return true; }
    if (act === 'bag-in') {
        const done = [];
        if ((!where || where === 'holds') && Array.isArray(bag.holds) && bag.holds.length) { const n = A.holdsImport?.(bag.holds) || 0; done.push(`булавок: ${n}`); delete bag.holds; }
        if ((!where || where === 'codex') && bag.codex?.sum) { if (A.codexImport?.(bag.codex)) done.push('свод'); delete bag.codex; }
        bagSet(bag.holds || bag.codex ? bag : null);
        A.toast('info', done.length ? `Положила: ${done.join(', ')}` : 'Нечего класть', '🧳 Чемоданчик');
    }
    if (act === 'bag-out') {
        if (!where || where === 'holds') delete bag.holds;
        if (!where || where === 'codex') delete bag.codex;
        bagSet(bag.holds || bag.codex ? bag : null);
    }
    A.updatePrompt?.();
    A.render();
    return true;
}
