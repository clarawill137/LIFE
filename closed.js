// Закрытая сцена (1.6) — по мотивам «Закрытой сцены» и «Параллельных сцен в посте» TavernOS HUD (alewwi), код свой;
// см. NOTICE-HUD.md. Её выбор 15.12 — п. 18.
// В группе Life и так не пускает отсутствующих (cast.js, стук). Здесь — про посторонних: пока сцена закрыта, модель
// не вводит новых людей (официант, соседи, курьер, звонок), если их не позовут из самой сцены, и не уходит в
// «тем временем». Закрывается сама, когда начался секс или тяжёлый разговор (если включено), открывается сама со
// сменой места; руками — чип в Сцене. Отдельно: «Параллельные сцены в посте» — можно / никогда.

import { BOND_HEAVY as HEAVY } from './mood.js';

let A = null;
export function initClosed(api) { A = api; }
const esc = (v) => A.esc(v);

function cfg() {
    const s = A.settings();
    if (!s.closed || typeof s.closed !== 'object') s.closed = {};
    if (s.closed.on === undefined) s.closed.on = true;
    if (s.closed.auto === undefined) s.closed.auto = true;
    if (s.closed.cuts === undefined) s.closed.cuts = 'ok';   // ok | never
    return s.closed;
}
const on = () => !!A && A.settings().enabled !== false && cfg().on !== false;
function M() {
    const cm = A.chatMeta();
    if (!cm.closed || typeof cm.closed !== 'object') cm.closed = {};
    return cm.closed;
}
const placeNow = () => A.norm(A.locTop?.(A.worldState().scene?.location || '') || A.worldState().scene?.location || '');

/** Закрыта ли сейчас: руками, или сама (секс / тяжёлый разговор) — в этом месте. */
export function closedNow() {
    if (!on() || !A.hasChat()) return null;
    const m = M();
    const place = placeNow();
    if (m.hand && m.place === place) return { why: 'руками' };
    if (m.hand && m.place !== place) { m.hand = false; try { A.saveMeta(); } catch { /* */ } }
    if (m.open === place) return null;   // открыла руками здесь
    if (cfg().auto) {
        let mood = null;
        try { mood = A.moodNow?.(); } catch { /* */ }
        if (mood?.intimOn) return { why: 'близость' };
        if (mood?.bondOn && HEAVY.includes(mood.btone)) return { why: 'тяжёлый разговор' };
    }
    return null;
}

export function closedPrompt(type) {
    if (!on() || !A.hasChat() || type === 'quiet' || type === 'impersonate') return '';
    const out = [];
    const c = closedNow();
    if (c) out.push('[Закрытая сцена: никого нового — ни официантов, ни соседей, ни курьеров, ни звонков и сообщений, если их не позовут из самой сцены; не уходи в «тем временем» к другим. В кадре только те, кто здесь.]');
    else if (cfg().cuts === 'never') out.push('[Ответ остаётся в этой сцене: что делают другие в других местах — только за кадром, без «тем временем».]');
    return out.join('\n');
}

export function closedSceneHtml() {
    if (!on()) return '';
    const c = closedNow();
    return `<div class="lf-closed"><button class="lf-chip${c ? ' on' : ''}" data-act="cls-toggle">${c ? `🚪 Сцена закрыта · ${esc(c.why)}` : '🚪 Закрыть сцену'}</button><small>${c ? 'никого постороннего, без «тем временем»' : 'никого нового, пока не позовёте'}</small></div>`;
}

export function closedClick(act) {
    if (!act.startsWith('cls-')) return false;
    const m = M();
    const place = placeNow();
    if (act === 'cls-toggle') {
        if (closedNow()) { m.hand = false; m.open = place; }
        else { m.hand = true; m.place = place; delete m.open; }
    }
    A.saveMeta(); A.updatePrompt?.(); A.render?.();
    return true;
}

/** Новое место — ручное «открыто здесь» больше не держим. */
export function closedAfterPost() {
    const m = M();
    if (m.open && m.open !== placeNow()) { delete m.open; A.saveMeta(); }
}

export function closedCfgHtml(s, sw) {
    const c = cfg();
    return `${sw('on', '🚪 Закрытая сцена: никого постороннего, без «тем временем»', c, 'closed.on')}
        ${sw('auto', '🚪 Закрывать само на сексе и тяжёлых разговорах (до смены места)', c, 'closed.auto')}
        <div class="lf-field"><label>Параллельные сцены в посте</label><select data-set="closed.cuts"><option value="ok" ${c.cuts !== 'never' ? 'selected' : ''}>можно, кроме закрытой сцены</option><option value="never" ${c.cuts === 'never' ? 'selected' : ''}>никогда — ответ всегда в этой сцене</option></select></div>`;
}
