// Life — посев «от Claude»: лорбук «Life — от Claude» (живёт только на сервере — приезжает мостом вместе
// с остальными лорбуками; в промпт не попадает: записи выключены, ключей нет). В каждой записи — JSON:
//   { "chat": "имя чата", "restoreDates": "smart" | "all",
//     "days": { "ГГГГ-ММ-ДД": { "text": "что было", "open": ["что осталось открытым"] } } }
//   { "feats": { "{{user}}" | "имя": [{ "year": 2014, "t": "что сделал(а)", "public": "как видели люди" }] } }
//   1.17.2 — общее: даты рождения. secret — в истории её ещё никто не знает: модель молчит, пока дата не прозвучит в чате (born.js):
//   { "born": { "имя" | "{{user}}": "ДД.ММ.ГГГГ" | { "date": "ДД.ММ.ГГГГ", "secret": true, "why": "что узнали и почему дата была другая",
//       "first": "как назвать первый день рождения после этого" } } }
//   0.64 — к чату (вместе с "chat"): «Узнавание» и «Жизнь» персонажа, написанные не по карточке, а по всему прочитанному:
//   { "chat": "…", "johari": [{ "who": "имя" | "{{user}}", "by": "{{user}}" | "имя", "kind": "blind|hidden|unknown|past",
//       "t": "суть", "tell": "признак", "when": "когда", "vs": "с чем спорит", "react": "как примет", "heavy": false }],
//     "inner": { "имя": { "dropCard": true, "thoughts": [{ "t": "…", "w": 2 }], "wants": [{ "t": "…", "with": "…" }] } },
//     "prefs": { "имя": { "dropCard": true, "like": ["…"], "dislike": ["…"] } },
//     "lust":  { "имя": { "dropCard": true, "traits": [{ "kind": "kink|fetish|nogo|cold|libido|exp", "t": "…" }] } },
//     "prof":  { "имя": { "hobbies": ["…"], "turnons": ["…"], "bed": ["…"], "drop": ["дословно убрать"], "romance": { "style": "…" } } },
//     "core":  { "имя": "• строка\n• строка" } }
//   0.71 — к чату: счета людей, регулярные доходы и платежи дома (wallet.js; карта {{user}} — "phone": true, банк Телефона):
//   { "chat": "…", "wallet": { "cur": "$", "accs": [{ "id": "h1", "who": "{{user}}", "name": "…", "kind": "card|cash|save|invest|trust|corp",
//       "phone": true, "main": true, "lock": false, "base": 0, "note": "…" }],
//     "flows": [{ "id": "…", "kind": "in|out|move", "what": "…", "amount": 0, "acc": "h1", "to": "b1", "day": 1, "months": [1, 7],
//       "vary": "heat|cool", "home": true, "last": "ГГГГ-ММ" }], "home": { "payer": "h1" } } }
// Каждая запись применяется один раз (на свою версию текста): что потом поправлено руками — не перезаписывается.

import { restoreDates, setDaySummary } from './days.js';
import { setFeats } from './hero.js';
import { johariSeed } from './johari.js';
import { innerSeed, profSeed } from './inner.js';
import { prefsSeed } from './sim.js';
import { lustSeed } from './lust.js';
import { coreSeed } from './ooc.js';
import { walletSeed } from './wallet.js';
import { bornSeed } from './born.js';

let A = null;
export function initSeed(api) { A = api; }

export const SEED_BOOK = 'Life — от Claude';

async function wiMod() { try { return await import('/scripts/world-info.js'); } catch { return null; } }

/** Записи посева: [{ id, p }] — p разобран из JSON; битые и пустые — мимо. */
async function seedEntries() {
    const W = await wiMod();
    if (!W?.loadWorldInfo) return [];
    let data = null;
    try { data = await W.loadWorldInfo(SEED_BOOK); } catch { return []; }
    const out = [];
    for (const e of Object.values(data?.entries || {})) {
        const t = String(e?.content || '').trim();
        if (!t.startsWith('{')) continue;
        let p = null;
        try { p = JSON.parse(t); } catch { console.warn(`[Life] посев: запись «${e?.comment || e?.uid}» — не JSON`); continue; }
        if (p && typeof p === 'object') out.push({ id: `${e?.uid ?? ''}:${A.hash(t)}`, p, what: String(e?.comment || '') });
    }
    return out;
}

const who = (n) => (/^\{\{user\}\}$/i.test(String(n).trim()) ? A.ctx().name1 : String(n || '').trim());

let running = false;
/** Применить посев к этому чату (и общее — подвиги). Вернёт, что сделано, или null. */
export async function seedApply() {
    if (running || !A?.hasChat?.()) return null;
    running = true;
    try {
        const list = await seedEntries();
        if (!list.length) return null;
        const s = A.settings();
        const cm = A.chatMeta();
        const doneG = new Set(Array.isArray(s.seedDone) ? s.seedDone : []);
        const doneC = new Set(Array.isArray(cm.seedDone) ? cm.seedDone : []);
        const was = doneC.size + doneG.size;
        const chatId = String(A.ctx().chatId || A.ctx().getCurrentChatId?.() || '');
        const res = { days: 0, feats: 0, dates: 0, life: 0, money: 0, born: 0 };
        for (const { id, p } of list) {
            // общее (не к чату) — подвиги
            if (p.feats && typeof p.feats === 'object' && !doneG.has(id)) {
                for (const [n, feats] of Object.entries(p.feats)) {
                    if (!Array.isArray(feats) || !who(n)) continue;
                    setFeats(who(n), feats);
                    res.feats++;
                }
                doneG.add(id);
            }
            if (p.born && typeof p.born === 'object' && !doneG.has(id)) {   // 1.17.2: даты рождения
                try { res.born += bornSeed(Object.fromEntries(Object.entries(p.born).map(([n, v]) => [who(n), v]))); } catch (e) { console.warn('[Life] посев: даты рождения', e); }
                doneG.add(id);
            }
            // к чату — дни и даты; чужой чат — подождёт, пока откроешь свой
            const LIFE_KEYS = ['johari', 'inner', 'prefs', 'lust', 'prof', 'core', 'wallet'];
            if (!(p.chat || p.days || p.restoreDates || LIFE_KEYS.some(k => p[k])) || doneC.has(id)) continue;
            if (p.chat && A.norm(p.chat) !== A.norm(chatId)) continue;
            if (p.restoreDates) {
                try { const r = await restoreDates({ smart: p.restoreDates !== 'all' }); res.dates += r.restored || 0; }
                catch (e) { console.warn('[Life] посев: даты', e); }
            }
            for (const [key, v] of Object.entries(p.days && typeof p.days === 'object' ? p.days : {})) {
                const text = String(typeof v === 'string' ? v : v?.text || '').trim();
                if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !text) continue;
                setDaySummary(key, text, Array.isArray(v?.open) ? v.open : []);
                res.days++;
            }
            // 0.64: «Жизнь» и «Узнавание» — только в своём чате (эпоха и люди — его)
            if (LIFE_KEYS.some(k => p[k])) {
                if (!p.chat) { doneC.add(id); continue; }
                const each = (o, f) => { for (const [n, v] of Object.entries(o && typeof o === 'object' ? o : {})) { try { res.life += f(who(n), v) || 0; } catch (e) { console.warn('[Life] посев: жизнь', e); } } };
                try { res.life += johariSeed(p.johari) || 0; } catch (e) { console.warn('[Life] посев: узнавание', e); }
                each(p.inner, innerSeed);
                each(p.prefs, prefsSeed);
                each(p.lust, lustSeed);
                each(p.prof, profSeed);
                each(p.core, coreSeed);
                try { res.money += walletSeed(p.wallet, who) || 0; } catch (e) { console.warn('[Life] посев: счета', e); }
            }
            doneC.add(id);
        }
        cm.seedDone = [...doneC].slice(-50);
        s.seedDone = [...doneG].slice(-50);
        // 1.9: сеять нечего — и сохранять нечего (раньше каждое открытие чата гнало на сервер весь чат, 60+ МБ, просто так)
        if (doneC.size + doneG.size === was) return null;
        A.saveMeta();
        A.saveSettings();
        if (!res.days && !res.feats && !res.dates && !res.life && !res.money && !res.born) return null;
        A.toast('success', [res.dates ? `вернула даты Horae: ${res.dates}` : '', res.days ? `дни: ${res.days}` : '', res.feats ? `подвиги: ${res.feats}` : '', res.life ? `жизнь и узнавание: ${res.life}` : '', res.money ? `счета и платежи: ${res.money}` : '', res.born ? `даты рождения: ${res.born}` : ''].filter(Boolean).join(' · '), '✦ Life — от Claude', { timeOut: 6000 });
        A.updatePrompt?.();
        A.render?.();
        return res;
    } catch (e) {
        console.warn('[Life] посев', e);
        return null;
    } finally { running = false; }
}
