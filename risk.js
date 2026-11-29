// Шанс на попытку (0.88; идея — кубики Marinara Engine: исход решает код, модель только рассказывает; код свой).
// Когда в твоём посте персонаж ПЫТАЕТСЯ сделать что-то с неочевидным исходом — вскрыть, проскочить, соврать в лицо,
// выстрелить, — «Не пропусти» тем же запросом это замечает (отдельного вызова нет), а кубик бросает код: шанс по
// трудности с поправками на свежие раны, усталость и приступ Камней. Модель получает готовый исход и не может спасти
// попытку сюжетной удачей. Бросок держится за пост: свайпы и рероллы ответа — с тем же исходом. Под постом — 🎲 чип:
// шанс, что выпало, поправки; перебросить или «без кубика» — твоё право.

import { userIndexFor } from './reply.js';
import { hurtLevel } from './hurt.js';
import { innerNeeds } from './inner.js';
import { stonesNow } from './stones.js';
import { logAdd, luckShowAfter } from './luck.js';

let A = null;
export function initRisk(api) { A = api; }

const esc = (v) => A.esc(v);
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const userName = () => A.canonName(A.ctx().name1) || A.ctx().name1 || 'игрок';

// трудность → базовый шанс, %
export const BASE = { 1: 90, 2: 75, 3: 55, 4: 35, 5: 20 };
export const KINDS = ['сила', 'ловкость', 'скрытность', 'ложь', 'стрельба', 'бой', 'техника', 'убеждение', 'воля', 'состязание', 'другое'];
// исход → [коротко под постом, что сказать модели]
export const RES = {
    crit: ['блестяще', 'получилось блестяще — даже лучше, чем она рассчитывала'],
    ok: ['получилось', 'получилось — покажи, как именно'],
    cost: ['вышло с ценой', 'получилось, но с ценой: шум, след, потерянное время, лёгкая рана или чьё-то подозрение — одно, к месту'],
    fail: ['не вышло', 'не получилось — покажи, как именно сорвалось и как мир на это отвечает'],
    fumble: ['сорвалось', 'сорвалось, и с последствиями — стало хуже, чем было'],
};
// 0.93: состязание (карты, дартс, армрестлинг, бильярд, гонка) — тот же бросок, исход словами игры
export const RES_VS = {
    crit: ['разгромная победа', 'она выиграла с разгромом — соперник даже не успел понять, как'],
    ok: ['победа', 'она выиграла'],
    cost: ['победа на волоске', 'она выиграла на волоске — нервы, спорный момент, реванш напрашивается'],
    fail: ['проиграла', 'она проиграла — честно, соперник оказался сильнее в этот раз'],
    fumble: ['позорно проиграла', 'она проиграла с треском — и это будут вспоминать'],
};
const resOf = (rec) => (rec?.kind === 'состязание' ? RES_VS : RES)[rec?.res] || RES[rec?.res];

function cfg() {
    const s = A.settings();
    if (!s.risk || typeof s.risk !== 'object') s.risk = {};
    if (s.risk.on === undefined) s.risk.on = true;
    return s.risk;
}
export const riskOn = () => { try { return A.settings().enabled !== false && cfg().on !== false; } catch { return false; } };

function M() {
    const cm = A.chatMeta();
    if (!cm.risk || typeof cm.risk !== 'object') cm.risk = {};
    if (!cm.risk.list || typeof cm.risk.list !== 'object') cm.risk.list = {};
    return cm.risk;
}
const keyOf = (i) => { const m = A.chatArr()[i]; return m ? `${i}:${A.hash(m.mes || '')}` : ''; };
const recOf = (i) => { const k = keyOf(i); return k ? M().list[k] || null : null; };

// ───────────── кубик — чистые функции ─────────────

/** Поправки: { hurt: 0–4, needs: {energy, health, food}, stones: calm|hum|attack, plus, minus } → [{ t, v }]. */
export function riskMods(o = {}) {
    const out = [];
    const hv = { 1: -5, 2: -10, 3: -20, 4: -30 }[Number(o.hurt) || 0];
    if (hv) out.push({ t: `свежие раны (${o.hurt} из 4)`, v: hv });
    const n = o.needs || {};
    if (Number.isFinite(n.energy) && n.energy < 30) out.push({ t: 'вымотана', v: -10 });
    if (Number.isFinite(n.health) && n.health < 40) out.push({ t: 'нездорова', v: -10 });
    if (Number.isFinite(n.food) && n.food < 20) out.push({ t: 'голодна', v: -5 });
    if (o.stones === 'attack') out.push({ t: 'приступ Камней', v: -20 });
    else if (o.stones === 'hum') out.push({ t: 'Камни гудят', v: -5 });
    if (str(o.plus)) out.push({ t: str(o.plus).slice(0, 60), v: 10 });
    if (str(o.minus)) out.push({ t: str(o.minus).slice(0, 60), v: -10 });
    return out;
}
export function riskChance(hard, mods = []) {
    const h = Math.max(1, Math.min(5, Math.round(Number(hard) || 3)));
    return Math.max(5, Math.min(95, BASE[h] + mods.reduce((a, m) => a + (Number(m.v) || 0), 0)));
}
/** d100: 1–5 — блестяще (если шанс не безнадёжный), до шанса — получилось, чуть выше — с ценой, 96+ — сорвалось. */
export function riskOutcome(chance, roll) {
    if (roll <= 5 && chance >= 20) return 'crit';
    if (roll <= chance) return 'ok';
    if (roll >= 96) return 'fumble';
    if (roll <= chance + 12) return 'cost';
    return 'fail';
}
export function d100() {
    try { const a = new Uint32Array(1); globalThis.crypto.getRandomValues(a); return (a[0] % 100) + 1; } catch { return Math.floor(Math.random() * 100) + 1; }
}

function modsNow(plus, minus) {
    const U = userName();
    let hurt = 0, needs = null, stones = '';
    try { hurt = hurtLevel(U); } catch { /* */ }
    try { needs = innerNeeds(U); } catch { /* */ }
    try { const s = stonesNow(); if (s && A.sameName(s.who, U)) stones = s.mode; } catch { /* */ }
    return riskMods({ hurt, needs: needs || {}, stones, plus, minus });
}
function roll(rec) {
    rec.mods = modsNow(rec.plus, rec.minus);
    rec.chance = riskChance(rec.hard, rec.mods);
    rec.roll = d100();
    rec.res = riskOutcome(rec.chance, rec.roll);
    rec.at = Date.now();
    return rec;
}
/** 0.93: строкой — для ленты бросков и редактора «Вкуса». */
export function riskLine(u) {
    const rec = recOf(u);
    if (!rec || rec.off) return '';
    return `${userName() ? A.shortName(userName()) : ''} пытается ${rec.what}: ${rec.chance}%, выпало ${rec.roll} — ${resOf(rec)?.[0] || ''}`;
}

// ───────────── вместе с «Не пропусти» ─────────────

const JOIN = (U) => `
Ещё risk — только если в этом посте ${U} сама ПЫТАЕТСЯ сделать что-то с неочевидным исходом, где неудача реальна и интересна: вскрыть, украсть, проскользнуть незаметно, догнать или удрать, соврать в лицо, выстрелить, ударить первой, обезвредить, взломать, удержать, уговорить чужого; или состязается на победу — карты, дартс, армрестлинг, бильярд, гонка, спор на ловкость (kind "состязание", hard — насколько силён соперник). НЕ risk: бытовое и то, что ей точно по силам; разговоры, нежность и близость; то, что решает другой персонаж; когда в /…/, ((…)) или [OOC] она сама задала исход. Поле "risk":{"what":"что пытается, 3–8 слов","kind":"${KINDS.join('|')}","hard":1–5 (насколько трудно именно ей сейчас: 1 — почти наверняка, 3 — пятьдесят на пятьдесят, 5 — почти невозможно),"plus":"что ей помогает по посту — коротко или пусто","minus":"что мешает — коротко или пусто"} или "risk":null.`;

/** Присоединиться к разбору поста u в «Не пропусти»: { system, input, tokens, take(j) } или null. */
export function riskJoin(u) {
    try {
        if (!riskOn() || !A.hasChat()) return null;
        const key = keyOf(u);
        if (!key || M().list[key]) return null;
        const cm = A.chatMeta();
        let taken = false;
        return {
            system: JOIN(A.shortName(userName())),
            input: '',
            tokens: 160,
            take: (j) => {
                if (taken || A.chatMeta() !== cm) return;
                taken = true;
                const r = j?.risk;
                if (!r || typeof r !== 'object' || !str(r.what)) return;
                const rec = roll({ what: str(r.what).slice(0, 80), kind: KINDS.includes(str(r.kind)) ? str(r.kind) : 'другое', hard: r.hard, plus: str(r.plus), minus: str(r.minus) });
                M().list[key] = rec;
                logAdd(u, 'risk', `${rec.what}: ${rec.chance}%, выпало ${rec.roll} — ${resOf(rec)?.[0] || ''}`);
                const keys = Object.keys(M().list).sort((a, b) => parseInt(a) - parseInt(b));
                for (const k of keys.slice(0, Math.max(0, keys.length - 60))) delete M().list[k];
                A.saveMeta();
                A.paintSoon?.();
            },
        };
    } catch (e) { console.warn('[Life] шанс', e); return null; }
}

/** Заметка модели: исход уже решён кубиком. */
export function riskPrompt(type) {
    if (!riskOn() || !A.hasChat() || ['quiet', 'impersonate', 'continue'].includes(type)) return '';
    const u = userIndexFor(type);
    if (u < 0) return '';
    const rec = recOf(u);
    if (!rec || rec.off || !RES[rec.res]) return '';
    const U = A.shortName(userName());
    return `[Шанс (кубик бросила Life, не ты): ${U} пытается ${rec.what} — ${resOf(rec)[1]}. Исход решён: не меняй его и не спасай её сюжетной удачей; её ход не переписывай — покажи, чем обернулась попытка, и как на это отвечают мир и люди.]`;
}

// ───────────── под твоим постом ─────────────

const open = new Set();
const sign = (v) => (v > 0 ? `+${v}` : String(v));

export function paintRisk(el, id) {
    const old = el.querySelector(':scope .lf-risk');
    const m = A.chatArr()[id];
    const rec = m?.is_user && riskOn() ? recOf(id) : null;
    if (!rec) { old?.remove(); return; }
    // 0.93: сюрприз — исход виден, когда пришёл ответ (или сразу — в настройках кубиков)
    const hide = !rec.off && luckShowAfter() && !A.chatArr().slice(id + 1).some(x => x && !x.is_user && !x.is_system) && !rec.seen;
    const label = rec.off ? 'без кубика — исход решает модель' : hide ? 'брошено — узнаешь из ответа' : `${rec.chance}% · выпало ${rec.roll} — ${resOf(rec)?.[0] || ''}`;
    const html = `<div class="lf-risk lf-own${rec.off ? ' off' : ''}${hide ? ' hid' : ` r-${rec.res}`}">
        <button class="lf-risk-chip" data-act="rk-open" data-mes="${id}">🎲 <b>${esc(rec.what)}</b> · ${esc(label)}</button>
        ${open.has(id) && !hide ? `<div class="lf-risk-card">
            <div>Трудность ${Math.round(Number(rec.hard) || 3)} из 5 — база ${BASE[Math.max(1, Math.min(5, Math.round(Number(rec.hard) || 3)))]}%${rec.mods?.length ? `; ${rec.mods.map(x => `${esc(x.t)} ${sign(x.v)}`).join('; ')}` : ''} → <b>${rec.chance}%</b></div>
            <div class="lf-risk-b"><button data-act="rk-re" data-mes="${id}">🎲 перебросить</button>${rec.off ? `<button data-act="rk-on" data-mes="${id}">вернуть кубик</button>` : `<button data-act="rk-off" data-mes="${id}">✕ без кубика</button>`}</div>
            <small>Свайп ответа держит тот же исход. Перебросила — свайпни ответ, чтобы он узнал.</small>
        </div>` : ''}
    </div>`;
    const sig = A.hash(html);
    if (old && old.dataset.sig === sig) return;
    old?.remove();
    const host = el.querySelector('.mes_block') || el;
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const node = tmp.firstElementChild;
    node.dataset.sig = sig;
    const anchor = host.querySelector(':scope > .mes_text');
    if (anchor) anchor.after(node); else host.append(node);
}

export function riskClick(act, el) {
    if (!act.startsWith('rk-')) return false;
    const i = Number(el.dataset.mes);
    const rec = recOf(i);
    if (!rec) return true;
    if (act === 'rk-open') { if (open.has(i)) open.delete(i); else open.add(i); }
    if (act === 'rk-open' && luckShowAfter() && !A.chatArr().slice(i + 1).some(x => x && !x.is_user && !x.is_system)) { rec.seen = true; A.saveMeta(); }
    if (act === 'rk-re') { roll(rec); rec.off = false; rec.seen = true; logAdd(i, 'risk', `переброс — ${rec.what}: ${rec.chance}%, выпало ${rec.roll} — ${resOf(rec)?.[0] || ''}`); A.toast('info', `${esc(rec.what)}: ${rec.chance}% · выпало ${rec.roll} — ${resOf(rec)[0]}`, '🎲 Новый бросок', { timeOut: 3000 }); }
    if (act === 'rk-off') rec.off = true;
    if (act === 'rk-on') rec.off = false;
    if (act !== 'rk-open') { A.saveMeta(); A.updatePrompt?.(); }
    A.paintSoon?.();
    return true;
}

/** «Что записал пост»: бросок у твоего поста. */
export function riskRecs(i) {
    const m = A.chatArr()[i];
    const rec = m?.is_user ? recOf(i) : null;
    if (!rec) return [];
    return [{ id: 'risk', g: 'Шанс', icon: 'dice', t: `${rec.what}: ${rec.chance}%, выпало ${rec.roll} — ${rec.off ? 'кубик снят' : resOf(rec)?.[0] || ''}`, del: rec.off ? null : () => { rec.off = true; } }];
}
