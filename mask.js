// Маска и «Заметил ли кто-то?» (1.6) — по мотивам «Социального разоблачения» и кубика «Заметили ли» TavernOS HUD
// (alewwi), код свой; см. NOTICE-HUD.md. Её выбор 15.12 — п. 9.
// Летописец метит: у кого при свидетелях соскользнула маска — что прячет (чувства, враньё, беременность, рану, страх),
// что выдало и насколько заметно. Под постом — чип 🎭; «🎲 Заметили?» бросает кубик КОДОМ: d100 против заметности,
// с поправками (сколько свидетелей, чуткие). Итог — под дымкой, тап — подсмотреть; «перевернуть» и «отменить».
// Модель узнаёт итог один раз, в следующем ответе. Пока кубик не брошен — никто ничего не знает.

import { str, arr, mount, clamp } from './hudkit.js';

let A = null;
export function initMask(api) { A = api; }
const esc = (v) => A.esc(v);

function cfg() {
    const s = A.settings();
    if (!s.mask || typeof s.mask !== 'object') s.mask = {};
    if (s.mask.on === undefined) s.mask.on = true;
    if (s.mask.user === undefined) s.mask.user = false;   // кубик и на её маску
    return s.mask;
}
const on = () => !!A && A.settings().enabled !== false && cfg().on !== false;

function M() {
    const cm = A.chatMeta();
    if (!cm.mask || typeof cm.mask !== 'object') cm.mask = {};
    if (!Array.isArray(cm.mask.list)) cm.mask.list = [];   // { id, who, hides, slip, risk, near, mes, roll }
    if (!Number.isFinite(cm.mask.seq)) cm.mask.seq = 0;
    return cm.mask;
}
const user = () => A.canonName(A.ctx().name1);
const here = () => [user(), ...(A.worldState().scene?.characters_present || [])].map(A.canonName).filter(Boolean);

const RULE = `
mask — у кого в этом посте ПРИ СВИДЕТЕЛЯХ соскользнула маска: человек что-то прячет (чувство, враньё, тайну, состояние — беременность, рану, страх, похмелье), а что-то его выдало: [{"who":"кто прячет","hides":"что прячет, 3-8 слов","slip":"что выдало, 3-10 слов","risk":0-100,"near":["кто рядом мог заметить"]}]. risk — насколько это заметно со стороны (дрогнул голос — 15, слёзы — 60, кровь на рукаве — 80). Без свидетелей, наедине, когда все и так знают — не пиши. Обычно пусто.`;

export function maskChron(i) {
    if (!on() || !A.hasChat()) return null;
    if (here().length < 3) return null;   // она + двое: иначе «свидетелей» нет
    return { key: '"mask": []', rule: RULE, tokens: 80, input: '' };
}

export function maskAfterPost(i, j) {
    if (!on()) return;
    const s = M();
    const keepRolls = new Map(s.list.filter(x => x.mes === i && x.roll).map(x => [A.norm(`${x.who}|${x.hides}`), x.roll]));
    s.list = s.list.filter(x => x.mes !== i);
    const u = user();
    for (const r of arr(j?.mask).slice(0, 3)) {
        const who = A.canonName(str(r?.who, 50));
        const hides = str(r?.hides, 90), slip = str(r?.slip, 110);
        if (!who || !hides) continue;
        if (A.sameName(who, u) && !cfg().user) continue;
        const near = arr(r?.near).map(n => A.canonName(str(n, 50))).filter(n => n && !A.sameName(n, who)).slice(0, 6);
        if (!near.length) continue;
        const x = { id: `mk${++s.seq}`, who, hides, slip, risk: clamp(Math.round(Number(r?.risk) || 20), 1, 95), near, mes: i };
        const old = keepRolls.get(A.norm(`${who}|${hides}`));
        if (old) x.roll = old;
        s.list.push(x);
    }
    // броски, брошенные до этого ответа, ушли в него (свайпы этого же ответа получат их снова)
    for (const x of s.list) if (x.roll && x.roll.sentAt === undefined && x.roll.at < i && !A.chatArr()[i]?.is_user) x.roll.sentAt = i;
    if (s.list.length > 60) s.list.splice(0, s.list.length - 60);
    A.saveMeta();
}

/** Бросок кодом: шанс = заметность + 6 за каждого лишнего свидетеля (до +18), не выше 95. Кто заметил — по жребию. */
export function rollMask(x, rnd = Math.random) {
    const chance = clamp(x.risk + Math.min(18, Math.max(0, x.near.length - 1) * 6), 1, 95);
    const d = 1 + Math.floor(rnd() * 100);
    const hit = d <= chance;
    const by = hit ? x.near[Math.floor(rnd() * x.near.length)] : '';
    x.roll = { d, chance, hit, by, seen: false, at: A.chatArr().length - 1 };
    return x.roll;
}

/** Какой пост сейчас пишется: свайп — тот же последний, иначе новый. */
const target = (type) => (type === 'swipe' ? A.lastAiIndex() : A.chatArr().length);

/** Модели — итог броска, один раз: в ответе после броска (и в его свайпах). */
export function maskPrompt(type) {
    if (!on() || !A.hasChat() || type === 'quiet' || type === 'impersonate') return '';
    const t = target(type);
    const ready = M().list.filter(x => x.roll && !x.roll.cancel && (x.roll.sentAt === undefined || x.roll.sentAt === t)).slice(-2);
    if (!ready.length) return '';
    return ready.map(x => x.roll.hit
        ? `[Кубик «Заметил ли кто-то»: ${A.shortName(x.roll.by)} заметил(а), что ${A.shortName(x.who)} ${x.slip ? `выдаёт себя — ${x.slip}` : 'что-то прячет'} (прячет: ${x.hides}). Пусть это отразится в ${A.shortName(x.roll.by)}: взгляд, пауза, вопрос сейчас или позже, вывод про себя. Всё сразу не раскрывай.]`
        : `[Кубик «Заметил ли кто-то»: никто не заметил, что ${A.shortName(x.who)} прячет ${x.hides}. Маска удержалась — свидетели ведут себя как прежде.]`).join('\n');
}

const chanceTxt = (x) => `${x.risk}%`;

/** Чип под постом. */
export function paintMask(el, id) {
    const list = on() ? M().list.filter(x => x.mes === id) : [];
    if (!list.length) { mount(el, 'lf-mask', '', A.hash); return; }
    mount(el, 'lf-mask', `<div class="lf-mask lf-own">${list.map(x => {
        const r = x.roll;
        const res = !r ? `<button class="lf-chip" data-act="mask-roll" data-id="${x.id}">🎲 Заметили?</button>`
            : r.cancel ? '<i>кубик отменён</i>'
            : `<button class="lf-mask-res${r.seen ? ' seen' : ''}" data-act="mask-peek" data-id="${x.id}">${r.seen ? (r.hit ? `👁 заметил(а) ${esc(A.shortName(r.by))}` : '🙈 никто не заметил') : 'итог под дымкой — тап'}</button>
               <small>${r.d} из ${r.chance}</small><button class="lf-link" data-act="mask-flip" data-id="${x.id}">перевернуть</button><button class="lf-link" data-act="mask-undo" data-id="${x.id}">отменить</button>`;
        return `<div class="lf-mask-r">🎭 <b>${esc(A.shortName(x.who))}</b> прячет ${esc(x.hides)}${x.slip ? ` — выдаёт: ${esc(x.slip)}` : ''} <small>(${chanceTxt(x)} · рядом: ${esc(x.near.map(A.shortName).join(', '))})</small> ${res}</div>`;
    }).join('')}</div>`, A.hash);
}

export function maskClick(act, el) {
    if (!act.startsWith('mask-')) return false;
    const s = M();
    const x = s.list.find(y => y.id === el.dataset.id);
    if (!x) return true;
    if (act === 'mask-roll') { rollMask(x); A.toast('info', 'Кубик брошен — итог под дымкой. Модель узнает его в следующем ответе', '🎲 Заметили?', { timeOut: 2500 }); }
    if (act === 'mask-peek' && x.roll) x.roll.seen = true;
    if (act === 'mask-flip' && x.roll) { x.roll.hit = !x.roll.hit; if (x.roll.hit && !x.roll.by) x.roll.by = x.near[0]; delete x.roll.sentAt; x.roll.flipped = true; }
    if (act === 'mask-undo' && x.roll) { if (x.roll.sentAt !== undefined) x.roll.cancel = true; else delete x.roll; }
    A.saveMeta(); A.updatePrompt?.(); A.paintSoon?.();
    const box = el.closest('.mes');
    if (box) paintMask(box, x.mes);
    return true;
}

export function maskRecs(i) {
    const s = M();
    return s.list.filter(x => x.mes === i).map(x => ({ id: `mask:${x.id}`, g: 'Тайны', icon: 'eye', t: `маска: ${A.shortName(x.who)} прячет ${x.hides}${x.slip ? ` — выдаёт: ${x.slip}` : ''} (${x.risk}%)`, del: () => { s.list = s.list.filter(y => y !== x); } }));
}

/** «Колокольчик»: кубики, которые ещё не брошены, и итоги под дымкой. */
export function maskInbox() {
    if (!on()) return [];
    const L = A.chatArr().length;
    return M().list.filter(x => L - 1 - x.mes <= 6 && (!x.roll || (!x.roll.seen && !x.roll.cancel))).map(x => ({ id: `mask:${x.id}`, ico: '🎭', t: !x.roll ? `${A.shortName(x.who)}: маска соскользнула — бросить «Заметили?»` : `${A.shortName(x.who)}: итог кубика под дымкой`, mes: x.mes }));
}

export function maskCfgHtml(s, sw) {
    const c = cfg();
    return `${sw('on', '🎭 Маска: что выдало при свидетелях — и кубик «Заметил ли кто-то?» под постом', c, 'mask.on')}
        ${sw('user', '🎭 Кубик и на твою маску (её прятанное тоже могут заметить)', c, 'mask.user')}`;
}
