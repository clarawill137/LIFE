// 🟢 Своё для GPT (1.12.0). GPT-6 хороша на тёплых сценах, а в постели и в драке пишет PG-13 — и часть зажатости наша: пресет
// просил больше, чем нужно («без отказов», «полностью», список анатомии), а рядом с постелью в книгах лежали строки про насилие
// в прошлом. Это не обход: у таких кусков для GPT свой текст — мягче и честно: что это за книга, кто в сцене, до какого места
// подробно; факты те же, без подробностей. Последнее слово всё равно за моделью. Другим моделям всё уходит как было.
//
// Сами тексты — в её лорбуке «Life — для GPT» (ни к чему не подключён, Life читает его сам); здесь — только замена в
// готовом запросе. Запись книги: ключ — что заменить, текст — на что:
//   @preset:gc-sex   блок пресета с таким identifier — целиком
//   @text            кусок любого служебного сообщения (лорбук, память, OOC): в тексте записи — что было, строка ===, что стало
//   @bed (@bed:f)    образец близости в «Нутре» — для героя (героини)
// Выключенная запись — не заменять. Посты истории не трогаются никогда — только служебные сообщения.
import { isGpt } from './nutro.js';
import { FEELS } from './nutro-feels.js';

let A = null;
let last = null;             // { done: [имена], cut } — последняя замена, для Пульта
export const BOOK = 'Life — для GPT';

function S() {
    const s = A.settings();
    if (!s.gpt || typeof s.gpt !== 'object') s.gpt = {};
    if (s.gpt.on === undefined) s.gpt.on = true;
    return s.gpt;
}
/** Отвечает GPT и своё для него включено (по этому же — заметки Life о близости: mood.js, lust.js). */
export const gptOn = () => { try { return !!A && A.settings().enabled !== false && S().on !== false && isGpt(); } catch { return false; } };

// ───────────── чистая часть ─────────────

/** Запись книги → { kind: 'preset' | 'text' | 'bed', name, from?, to } или null. */
export function rowOf(e) {
    if (!e || e.disable) return null;
    const key = (Array.isArray(e.key) ? e.key : []).map(x => String(x).trim()).find(x => /^@(?:preset|text|bed)\b/i.test(x));
    const m = key?.match(/^@(preset|text|bed)\s*:?\s*(.*)$/i);
    if (!m) return null;
    const kind = m[1].toLowerCase(), body = String(e.content || '').replace(/\r\n/g, '\n').trim();
    if (kind === 'text') {
        const p = body.split(/\n={3,}\n/);
        return p.length === 2 && p[0].trim().length > 7 ? { kind, name: String(e.comment || '').trim() || p[0].trim().slice(0, 40), from: p[0].trim(), to: p[1].trim() } : null;
    }
    if (kind === 'bed') {
        const p = FEELS.bed.pairs.find(x => x.g === (/^f/i.test(m[2]) ? 'f' : 'm'));
        return body ? { kind, name: 'Образец близости', from: p.fat, to: body } : null;
    }
    return m[2].trim() && body ? { kind, name: m[2].trim(), to: body } : null;
}

// Будуар: выпавшее на кубике, «впервые», намёки, фантазии и подгонка тел — не для GPT: ей обычная сцена, без списка. Кто какой в
// постели и границы (что нельзя) остаются. Своё у Life — lust.js и mood.js — короче сразу, там.
const TASTES = /^\[(?:Будуар — (?:к месту в этом ответе|впервые у|вне постели|тайное желание|её фантазия|[^:\]\n]{1,40} сейчас:)|Тела в этой близости:)[\s\S]*?\]$\n?/gm;
// куски своих заметок, где для GPT нужны другие слова (Пульт → «Огонь»)
const OWN = [['честно и полно, как велит пресет, без затемнения и скачка времени', 'на странице, как в романе для взрослых: без скачка времени, без тумана и без анатомии']];

/** Замена в служебных сообщениях. jobs: [{ name, from: [варианты], to }] → { done: [имена], cut: сколько строк про вкусы убрано }. */
export function swapCore(chat, jobs) {
    const done = [];
    let cut = 0;
    const each = (fn) => { for (const m of chat) { if (!['system', 'developer'].includes(m?.role)) continue; if (typeof m.content === 'string') m.content = fn(m.content); else if (Array.isArray(m.content)) for (const p of m.content) if (typeof p?.text === 'string') p.text = fn(p.text); } };
    for (const j of jobs) {
        let n = 0;
        each((t) => { for (const f of j.from) if (f && t.includes(f)) { n++; return t.split(f).join(j.to); } return t; });
        if (n) done.push(j.name);
    }
    each((t) => t.replace(TASTES, () => { cut++; return ''; }));
    return { done, cut };
}

// ───────────── таверна ─────────────

async function WI() { for (const p of ['/scripts/world-info.js', '../../../world-info.js']) { try { const m = await import(p); if (m?.loadWorldInfo) return m; } catch { /* следующий путь */ } } return null; }
async function rows() {
    const W = await WI();
    if (!W || (Array.isArray(W.world_names) && !W.world_names.includes(BOOK))) return [];
    const d = await W.loadWorldInfo(BOOK);
    return Object.values(d?.entries || {}).map(rowOf).filter(Boolean);
}

async function ready(d) {
    if (d?.dryRun || !Array.isArray(d?.chat) || !gptOn()) return;
    try {
        const c = A.ctx(), sub = (t) => { try { return String(c.substituteParams?.(t) ?? t).trim(); } catch { return String(t).trim(); } };
        const prompts = c.chatCompletionSettings?.prompts || [], jobs = [];
        for (const r of await rows()) {
            if (r.kind !== 'preset') { jobs.push({ name: r.name, from: [r.from, sub(r.from)], to: sub(r.to) }); continue; }
            const p = prompts.find(x => x?.identifier === r.name);
            if (p?.content) jobs.push({ name: p.name || r.name, from: [sub(p.content), String(p.content).trim()], to: sub(r.to) });
        }
        for (const [a, b] of OWN) jobs.push({ name: 'Пульт: Огонь', from: [a], to: b });
        const r = swapCore(d.chat, jobs);
        if (r.done.length || r.cut) { last = r; console.log(`[Life] своё для GPT: заменено ${r.done.length}${r.cut ? `, заметок о вкусах убрано ${r.cut}` : ''} — ${r.done.join(' · ')}`); }
    } catch (e) { console.warn('[Life] своё для GPT', e); }
}

export function initGpt(api) {
    A = api;
    const { eventSource, eventTypes: E } = A.ctx();
    if (!eventSource || !E?.CHAT_COMPLETION_PROMPT_READY) return;
    eventSource.on(E.CHAT_COMPLETION_PROMPT_READY, ready);      // «Подгонка» (fit.js) встаёт последней и считает уже это
}

/** Для строки «запрос» под чипом 🫀. */
export const gptLine = () => (last && gptOn() ? `своё для GPT: ${last.done.length}` : '');
export function gptHtml() {
    const on = S().on !== false;
    return `<div class="lf-pu-sub">Своё для GPT</div>
        <div class="lf-chips wrap"><button class="lf-chip${on ? ' on' : ''}" data-act="nu-gpt">проще про постель и жестокость</button></div>
        <div class="lf-hint">${on ? 'GPT-6 зажимается от требований «писать полностью» и от тяжёлого прошлого рядом с постелью. Вместо этих кусков пресета и книг ей уходят свои: обычная взрослая сцена — без анатомии, но и без тумана; драка — без смакования. Фетиши и кубик Будуара не уходят, границы — да. Другим моделям всё как было. Тексты — в лорбуке «Life — для GPT», их можно править.' : 'GPT получает то же, что все.'}${on && last ? ` В последний раз заменено: ${last.done.length}.` : ''}</div>`;
}
export function gptClick(act) {
    if (act !== 'nu-gpt') return false;
    S().on = S().on === false;
    A.saveSettings(); A.render?.();
    return true;
}
