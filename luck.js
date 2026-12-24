// Кубики (0.93). Её слова 29.11: «Кубик — темка… так ты себе просто дерешься и придумываешь — вот эта рана. А кубик
// даёт эффект неожиданности в моментах» и «на игрока, т.е. меня, пусть тоже действует по кубику». Исход решает код,
// модель рассказывает (идея — кубики Marinara Engine; код свой). Беременность кубик не решает («там своя драма»).
//  • ⚔ Бой: пока идёт схватка — обмен ударами на каждый ход: по ней, по Баки, по своим и по врагам. Промах / вскользь
//    (ушиб — не рана) / попал / тяжело / крит; рана — по оружию из рук и по месту. Поправки: укрытие, дистанция,
//    адреналин, нервы, кто уже ранен, выучка. Модель играет ровно выпавшее и новых ран не придумывает.
//  • 🏃 Погоня: разрыв на ход и помехи.   • 🧠 Триггеры: сила реакции — вокруг ступени (triggers.js).
//  • 👀 Узнавание в людном месте (crowd.js).   • 🚗 Дорога при «Отправиться» (route.js).
//  • 📞 Дозвон, 🧩 память Баки, 💥 сила и время реакции на сильный момент — тем же запросом «Не пропусти».
//  • Лента бросков (трекер 🎲 «Кубики»). Бросок держится за её пост: свайпы — с тем же исходом.
//    Под её постом исход виден после ответа (сюрприз) — или сразу, в настройках.
//  • 1.17.1 (её «чтоб кубики на состояние можно было перебросить», 24.12): 🎲 у каждой строки в карточке под постом —
//    новый бросок; прошлый снимается вместе с тем, что отложил «на потом». Ответ уже есть — новое сыграет свайп.

import { userIndexFor } from './reply.js';
import { pregnancies } from './zr.js';
import { hasShards } from './shards.js';
import { whereAll } from './whois.js';
import { eraId } from './scope.js';
import { toneGet } from './modes.js';
import { moodBrief } from './mood.js';
import { genderOf } from './qcolor.js';

let A = null;
export function initLuck(api) { A = api; }

const esc = (v) => A.esc(v);
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const userName = () => A.canonName(A.ctx().name1) || A.ctx().name1 || 'игрок';

const KINDS = { fight: 'бой', chase: 'погоня', trig: 'триггеры', crowd: 'узнавание', route: 'дорога', call: 'дозвон', mem: 'память', beat: 'реакция' };
function cfg() {
    const s = A.settings();
    if (!s.luck || typeof s.luck !== 'object') s.luck = {};
    const c = s.luck;
    if (c.on === undefined) c.on = true;
    if (!['after', 'now'].includes(c.show)) c.show = 'after';
    for (const k of Object.keys(KINDS)) if (c[k] === undefined) c[k] = true;
    return c;
}
export const luckOn = (k) => { try { return A.settings().enabled !== false && cfg().on !== false && (!k || cfg()[k] !== false); } catch { return false; } };
export const luckShowAfter = () => { try { return cfg().show !== 'now'; } catch { return true; } };

function M() {
    const cm = A.chatMeta();
    if (!cm.luck || typeof cm.luck !== 'object') cm.luck = {};
    const s = cm.luck;
    if (!s.roll || typeof s.roll !== 'object') s.roll = {};
    if (!Array.isArray(s.log)) s.log = [];
    if (!Array.isArray(s.later)) s.later = [];
    return s;
}
const postKey = (u) => { const m = A.chatArr()[u]; return m ? `${u}:${A.hash(m.mes || '')}` : ''; };
/** d20; not — число, которое выпало в прошлый раз: переброс всегда даёт другое. */
export function d20(not = 0) {
    const one = () => { try { const a = new Uint32Array(1); globalThis.crypto.getRandomValues(a); return (a[0] % 20) + 1; } catch { return Math.floor(Math.random() * 20) + 1; } };
    let n = one();
    while (n === not) n = one();
    return n;
}
const again = (prev) => (prev ? 'переброс — ' : '');
const pick = (list, r = Math.random()) => list[Math.floor(r * list.length) % list.length];

/** Лента бросков: { mes, kind, t } — последние 80. */
export function logAdd(mes, kind, t) {
    try {
        const s = M();
        s.log.push({ at: Date.now(), mes, kind, t: String(t || '').slice(0, 220) });
        if (s.log.length > 80) s.log.splice(0, s.log.length - 80);
    } catch { /* без чата */ }
}
function keep(key, make) {
    const s = M();
    if (s.roll[key]) return s.roll[key];
    const rec = make();
    if (!rec) return null;
    s.roll[key] = rec;
    const keys = Object.keys(s.roll);
    if (keys.length > 160) for (const k of keys.slice(0, keys.length - 160)) delete s.roll[k];
    A.saveMeta();
    return rec;
}

// ───────────── ⚔ бой — чистые функции ─────────────

const WEAPON = [
    ['gun', /пистолет|ствол|автомат|винтовк|дробовик|обрез|револьвер|ружь|снайпер|пулем|глок|кольт|беретт|узи|калаш|карабин|томпсон|люгер|вальтер/i],
    ['boom', /гранат|взрыв|бомб|мин[аы](?![а-яё])|c-?4|динамит|гранатом/i],
    ['blade', /нож|клинок|кинжал|меч(?![а-яё])|катан|топор|мачете|бритв|заточк|стекл|штык|скальпел|ножниц/i],
    ['blunt', /бит[аы]|дубин|труб[аы]|прут|приклад|кастет|молот|монтировк|палк|цеп(?![а-яё])|лом(?![а-яё])|стул|бутылк/i],
    ['energy', /энерги|бластер|луч|разряд|шокер|тазер|репульсор/i],
];
export function weaponOf(hands, name = '') {
    const h = String(hands || '');
    for (const [k, re] of WEAPON) if (re.test(h)) return k;
    if (/bucky|баки|барнс|зимн[а-яё]* солдат/i.test(name) && !/без руки|руки нет/i.test(h)) return 'arm';
    return 'fist';
}
const MELEE = new Set(['fist', 'blade', 'blunt', 'arm']);
// [вскользь, попал, тяжело, крит]
export const WOUND = {
    fist: ['ушиб, будет синяк', 'рассечение или сильный ушиб', 'перелом (нос, рёбра или пальцы)', 'нокдаун — оглушение, сотрясение'],
    arm: ['ушиб', 'сильный ушиб, рассечение', 'перелом', 'страшный удар — сотрясение'],
    blade: ['царапина', 'порез', 'глубокая резаная рана', 'колотая рана, сильное кровотечение'],
    blunt: ['ушиб', 'сильный ушиб, рассечение', 'перелом', 'сотрясение, тяжёлый перелом'],
    gun: ['пуля по касательной — ссадина', 'пуля в мякоть, навылет', 'пуля в кость или застряла, сильное кровотечение', 'тяжёлое огнестрельное — опасно'],
    boom: ['оглушило, звон в ушах', 'контузия, мелкие осколки', 'осколочные ранения, ожоги', 'тяжёлая контузия, много осколков'],
    energy: ['ожог-краснота', 'ожог', 'глубокий ожог', 'тяжёлый ожог'],
};
const FOE_OUT = ['задел — не всерьёз', 'ранен', 'выведен из строя', 'выведен из строя надолго'];
const PARTS = [['левое плечо', 3], ['правое плечо', 3], ['левое предплечье', 3], ['правое предплечье', 3], ['кисть', 2], ['бедро', 3], ['голень', 2], ['лицо', 2], ['голова', 1], ['спина', 2], ['рёбра', 2, 'torso'], ['бок', 2, 'torso']];
function partOf(r, noTorso) {
    const list = PARTS.filter(p => !(noTorso && p[2] === 'torso'));
    const total = list.reduce((a, p) => a + p[1], 0);
    let x = r * total;
    for (const p of list) { x -= p[1]; if (x <= 0) return p[0]; }
    return list[list.length - 1][0];
}
const TIER = (t) => (t <= 8 ? 0 : t <= 13 ? 1 : t <= 17 ? 2 : t <= 19 ? 3 : 4);   // 0 — мимо, 1 — вскользь, 2 — попал, 3 — тяжело, 4 — крит
const isBucky = (n) => /bucky|баки|барнс/i.test(String(n || ''));
const reach = (w, dist) => (MELEE.has(w) ? ['close', 'step'].includes(dist) : true);

/**
 * Обмен ударами на один ход. s — расстановка боя (fight.js), o: { user, pregnant: Set имён, rnd: () => 0..1, d20 }.
 * → [{ from, to, w, roll, tier, out, part, mine }] — mine: попало в игрока.
 */
export function exchange(s, o = {}) {
    const rnd = o.rnd || Math.random;
    const roll = o.d20 || (() => Math.floor(rnd() * 20) + 1);
    const same = o.same || ((a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase());
    const who = (s?.who || []).filter(w => w?.name);
    const own = who.filter(w => w.side === 'own' && w.state !== 'down');
    const foes = who.filter(w => w.side === 'foe' && w.state !== 'down');
    if (!own.length || !foes.length) return [];
    const cover = Array.isArray(s.cover) && s.cover.length > 0;
    const near = (list) => { const order = ['close', 'step', 'room', 'far']; const best = Math.min(...list.map(w => order.indexOf(w.dist) < 0 ? 2 : order.indexOf(w.dist))); return list.filter(w => (order.indexOf(w.dist) < 0 ? 2 : order.indexOf(w.dist)) === best); };
    const nerveAtk = { acts: 0, shakes: -2, frozen: -5, panics: -5, flees: -99 };
    const stateAtk = { ok: 0, hurt: -1, stunned: -3 };
    const out = [];
    // они — по нам
    for (const f of foes.slice(0, 4)) {
        const w = weaponOf(f.hands, f.name);
        const pool = near(own).filter(t => reach(w, t.dist) || reach(w, f.dist));
        if (!pool.length || (nerveAtk[f.nerve] ?? 0) < -50) continue;
        const t = pick(pool, rnd());
        const nat = roll();
        let mod = (nerveAtk[f.nerve] ?? 0) + (stateAtk[f.state] ?? 0);
        if (['gun', 'boom', 'energy'].includes(w) && cover && ['room', 'far'].includes(t.dist)) mod -= 3;
        if (w === 'gun' && t.dist === 'far') mod -= 2;
        if ((Number(t.adr) || 0) >= 70) mod -= 1;
        if (t.nerve === 'frozen') mod += 2;
        mod += { ok: 0, hurt: 1, stunned: 3 }[t.state] ?? 0;
        if (isBucky(t.name)) mod -= 2;
        else if (same(t.name, o.user)) mod -= 1;
        let tier = nat === 1 ? 0 : nat === 20 ? 4 : TIER(nat + mod);
        if (tier >= 2 && isBucky(t.name) && MELEE.has(w)) tier -= 1;            // суперсолдат держит удар
        const preg = o.pregnant?.has?.(String(t.name || '').toLowerCase());
        if (preg && ['boom', 'energy'].includes(w)) tier = Math.min(tier, 2);
        // 0.93: её «Гашение» на этот ход («Сила») срезает пулю, взрыв, энергию
        let g = null;
        try { g = tier ? o.guard?.(t.name, w) : null; } catch { g = null; }
        const was = tier;
        if (g?.cut) tier = Math.max(0, tier - g.cut);
        const part = tier ? partOf(rnd(), preg) : '';
        const miss = was && !tier && g ? (g.t || 'погасила') : (MELEE.has(w) && isBucky(t.name) ? 'мимо — блок рукой' : 'мимо');
        out.push({ from: f.name, to: t.name, w, roll: nat, tier, out: tier ? `${WOUND[w][Math.min(3, tier - 1)]}${g?.cut ? ' (часть погасила)' : ''}` : miss, part, mine: same(t.name, o.user), guard: !!g?.cut });
    }
    // мы — по ним (кроме игрока: её попытки решает «Шанс»)
    for (const a of own.filter(x => !same(x.name, o.user)).slice(0, 3)) {
        if ((nerveAtk[a.nerve] ?? 0) < -50) continue;
        const w = weaponOf(a.hands, a.name);
        const pool = near(foes).filter(t => reach(w, t.dist) || reach(w, a.dist));
        if (!pool.length) continue;
        const t = pick(pool, rnd());
        const nat = roll();
        let mod = (nerveAtk[a.nerve] ?? 0) + (stateAtk[a.state] ?? 0) + (isBucky(a.name) ? 3 : 0);
        if (['gun', 'boom', 'energy'].includes(w) && cover && ['room', 'far'].includes(t.dist)) mod -= 1;
        mod += { ok: 0, hurt: 1, stunned: 3 }[t.state] ?? 0;
        const tier = nat === 1 ? 0 : nat === 20 ? 4 : TIER(nat + mod);
        out.push({ from: a.name, to: t.name, w, roll: nat, tier, out: tier ? FOE_OUT[Math.min(3, tier - 1)] : 'мимо', part: '', mine: false, ours: true });
    }
    return out;
}
const W_RU = { fist: 'кулаки', arm: 'рука', blade: 'клинок', blunt: 'удар', gun: 'выстрел', boom: 'взрыв', energy: 'энергия' };
export function exchangeLine(x, short = (n) => n) {
    return `${short(x.from)} (${W_RU[x.w]}) → ${short(x.to)}: ${x.out}${x.part ? `, ${x.part}` : ''}`;
}

// погоня: d20 → сдвиг разрыва и помеха/удача
export function chaseStep(nat, mod = 0) {
    const t = nat + mod;
    const d = t <= 3 ? -25 : t <= 8 ? -10 : t <= 12 ? 0 : t <= 17 ? 10 : 25;
    return { d, ev: nat === 1 ? 'помеха — тупик, пробка, толпа или запертая дверь' : nat === 20 ? 'удача — короткий путь, проходной двор, зелёный свет' : '' };
}

// ───────────── ⚔ в промпт ─────────────

function pregSet() {
    try { return new Set(pregnancies().map(p => String(p.mother || '').toLowerCase()).filter(Boolean)); } catch { return new Set(); }
}
/** Обмен этого хода по расстановке s. */
function swing(u, s) {
    const user = userName();
    const guard = (name, w) => { try { return A.sameName(name, user) ? globalThis.HedyPower?.guard?.(u, w) || null : null; } catch { return null; } };
    return exchange(s, { user, pregnant: pregSet(), d20: () => d20(), same: (a, b) => A.sameName(a, b), guard });
}
/** Шаг погони; prev — прошлый бросок, если его перебрасывают. */
function dash(s, prev = null) {
    const own = (s?.who || []).filter(w => w.side === 'own');
    const mod = s ? (own.some(w => w.state === 'hurt' || w.state === 'stunned') ? -2 : 0) + (own.length && own.every(w => (Number(w.adr) || 0) >= 60) ? 1 : 0) : 0;
    const nat = d20(prev?.nat);
    return { nat, ...chaseStep(nat, mod), dist: prev?.dist ?? s?.chase?.dist ?? 50 };
}
const chaseLine = (c) => `погоня: ${c.d > 0 ? '+' : ''}${c.d}${c.ev ? ` · ${c.ev}` : ''}`;
function fightRec(type) {
    if (!luckOn('fight') && !luckOn('chase')) return null;
    const u = userIndexFor(type);
    // на свайпе — расстановка до ответа (обычно её уже вернула «память вариантов», vfx.js; выключена — берём «до» сами)
    const s = u >= 0 && A.fightAt ? A.fightAt(u) : A.fightNow?.();
    if (!s || !['clash', 'chase'].includes(s.stage)) return null;
    const key = `fight:${u >= 0 ? postKey(u) : `ai${A.chatArr().length}`}`;
    return keep(key, () => {
        const rec = { u, stage: s.stage, at: Date.now() };
        if (s.stage === 'clash' && luckOn('fight')) {
            rec.ex = swing(u, s);
            if (!rec.ex.length) return null;
            for (const x of rec.ex) logAdd(u, 'fight', exchangeLine(x, A.shortName));
        } else if (s.stage === 'chase' && luckOn('chase')) {
            rec.chase = dash(s);
            logAdd(u, 'chase', chaseLine(rec.chase));
        } else return null;
        return rec;
    });
}
function fightNote(rec) {
    if (!rec) return '';
    const U = A.shortName(userName());
    if (rec.ex?.length) {
        const mine = rec.ex.some(x => x.mine && x.tier);
        return `[Бой — обмен этого хода по кубику Life (исходы уже решены — сыграй ровно их; порядок и как это выглядит — из сцены): ${rec.ex.map(x => exchangeLine(x, A.shortName)).join('; ')}. Новых ран сверх этого списка не придумывай.${mine ? ` Попадание в ${U} решил кубик — это исключение из «не пиши за игрока»: опиши, куда попало и что видно снаружи (кровь, как её отбросило, как она пошатнулась), но не её слова, решения и мысли.` : ''}]`;
    }
    if (rec.chase) {
        const c = rec.chase;
        const to = Math.max(0, Math.min(100, Math.round((Number(c.dist) || 50) + c.d)));
        return `[Погоня — кубик Life: разрыв ${c.d > 0 ? `+${c.d}` : c.d === 0 ? 'держится' : c.d} (было ${c.dist}/100 → станет ~${to}; 0 — догнали, 100 — ушли)${c.ev ? `; ${c.ev}` : ''}. Сыграй ровно это.]`;
    }
    return '';
}

// ───────────── 🧠 триггеры (вызывает triggers.js) ─────────────

const TRIG_OUT = { '-2': 'почти не тронуло', '-1': 'удержался — слабее обычного', 0: '', 1: 'накрыло сильнее обычного' };
const trigShift = (t) => (t <= 4 ? 1 : t <= 15 ? 0 : t <= 19 ? -1 : -2);
const trigSay = (who, word, r) => `${A.shortName(who)} — «${word}»: ${r.nat} — ${TRIG_OUT[r.shift] || 'как обычно'}`;
/** Сила реакции вокруг ступени: d20 + поправки (support: рядом свой человек; raw: нервы сырые; hurt: раны). Стабильно на пост. */
export function trigLuck(u, who, word, lvl, o = {}) {
    if (!luckOn('trig') || !lvl) return { lvl, why: '' };
    const key = `trig:${postKey(u)}:${A.canonName(who) || who}:${String(word || '').toLowerCase()}`;
    const mod = (o.support ? 3 : 0) - (o.raw ? 3 : 0) - (o.hurt ? 2 : 0);
    const rec = keep(key, () => {
        const nat = d20();
        const r = { nat, shift: trigShift(nat + mod), at: Date.now() };
        logAdd(u, 'trig', trigSay(who, word, r));
        return r;
    });
    if (!rec) return { lvl, why: '' };
    rec.mod = mod;   // чем бросок поправлен сейчас — для переброса
    return { lvl: Math.max(1, Math.min(3, lvl + rec.shift)), why: TRIG_OUT[rec.shift] ? `кубик: ${TRIG_OUT[rec.shift]}` : '' };
}

// ───────────── 👀 узнавание (вызывает crowd.js) ─────────────

export const CROWD_OUT = ['никто не узнал', 'кто-то узнал и молчит, косится', 'узнали — шепчутся, кто-то снимает на телефон', 'подходят — автограф, вопрос или претензия', 'сняли и выложили — завтра это в таблоидах'];
/** Раз на место и день: насколько узнают тех, кого есть за что узнать. → { lvl, t } */
export function crowdLuck(loc, date, names = []) {
    if (!luckOn('crowd') || !names.length) return null;
    return keep(`crowd:${A.placeKey ? A.placeKey(loc) : loc}:${date || ''}`, () => {
        const nat = d20();
        const lvl = nat <= 8 ? 0 : nat <= 13 ? 1 : nat <= 17 ? 2 : nat <= 19 ? 3 : 4;
        logAdd(A.chatArr().length - 1, 'crowd', `${names.map(A.shortName).join(', ')} в людном месте: ${nat} — ${CROWD_OUT[lvl]}`);
        return { nat, lvl, t: CROWD_OUT[lvl], at: Date.now() };
    });
}

// ───────────── 🚗 дорога (вызывает route.js) ─────────────

/** Раз на поездку: что в пути. → строка или '' */
export function routeLuck(from, to, how) {
    if (!luckOn('route') || !from || !to) return '';
    const st = A.worldState?.() || {};
    const forties = (() => { try { return /194|forties|40/.test(String(eraId?.() || '')); } catch { return false; } })();
    const rec = keep(`route:${from}>${to}:${how || ''}:${st.timestamp?.story_date || ''}:${st.timestamp?.story_time || ''}`, () => {
        const nat = d20();
        const t = nat <= 3 ? 'задержка — авария или пробка, дорога выйдет почти вдвое дольше'
            : nat <= 6 ? (forties ? 'проверка — военный патруль, документы' : 'проверка — патруль или полиция, документы')
            : nat <= 16 ? '' : nat <= 19 ? 'доехали быстрее, чем думали' : 'встреча по дороге — кто-то знакомый или совсем неожиданный';
        logAdd(A.chatArr().length - 1, 'route', `${from} → ${to}: ${nat}${t ? ` — ${t}` : ' — гладко'}`);
        return { nat, t, at: Date.now() };
    });
    return rec?.t ? `кубик в дороге: ${rec.t}` : '';
}

// ───────────── 📞 💥 🧩 — тем же запросом «Не пропусти» ─────────────

const JOIN = (U, mem) => `
Ещё поля (каждое — только если это есть в посте, иначе null):
"call":{"who":"имя"} — ${U} звонит, набирает или пишет сообщение кому-то, кого нет рядом;
"beat":{"who":"кто из персонажей реагирует — имя","what":"что за момент, 3–8 слов"} — в посте сильный эмоциональный момент для другого персонажа: признание, ссора, обвинение, подарок, предложение, тяжёлая правда, уход;${mem.length ? `
"cue":{"who":"${mem.join('|')}","what":"зацепка, 3–8 слов"} — в посте есть то, что может разбудить у него память о прошлом: место, запах, песня, слово, человек из того времени;` : ''}`;

export function luckJoin(u) {
    try {
        if (!luckOn() || !A.hasChat() || !(luckOn('call') || luckOn('beat') || luckOn('mem'))) return null;
        const key = postKey(u);
        if (!key || M().roll[`join:${key}`]) return null;
        const here = (A.worldState().scene?.characters_present || []).map(A.canonName);
        const mem = luckOn('mem') ? here.filter(n => { try { return hasShards(n); } catch { return false; } }).map(A.shortName) : [];
        const cm = A.chatMeta();
        let taken = false;
        return {
            system: JOIN(A.shortName(userName()), mem), input: '', tokens: 200,
            take: (j) => {
                if (taken || A.chatMeta() !== cm) return;
                taken = true;
                const rec = { at: Date.now() };
                const call = j?.call && str(j.call.who) && luckOn('call') ? callRoll(u, str(j.call.who).slice(0, 50)) : null;
                const beat = j?.beat && str(j.beat.who) && luckOn('beat') ? beatRoll(u, A.canonName(str(j.beat.who)) || str(j.beat.who), str(j.beat.what).slice(0, 80)) : null;
                const cue = j?.cue && str(j.cue.what) && luckOn('mem') ? cueRoll(u, A.canonName(str(j.cue.who)) || str(j.cue.who), str(j.cue.what).slice(0, 80)) : null;
                if (call) rec.call = call;
                if (beat) rec.beat = beat;
                if (cue) rec.cue = cue;
                M().roll[`join:${key}`] = rec;
                A.saveMeta();
                A.paintSoon?.();
            },
        };
    } catch (e) { console.warn('[Life] кубики: разбор', e); return null; }
}

export const CALL_OUT = ['не взял — не слышит или не может', 'сбросил — перезвонит позже', 'взял не сразу, после долгих гудков', 'взял сразу'];
function callRoll(u, who, prev = null) {
    let doing = '';
    try { doing = String(whereAll().find(x => A.sameName(x.who, who))?.doing || ''); } catch { /* */ }
    const busy = /миссия|задани|операци|бой|допрос|совещан|встреч|за рул|в дороге|самол[её]т|лаборатор|смен[аеуы]/i.test(doing);
    const sleep = /спит|сон|ночь/i.test(doing);
    const nat = d20(prev?.nat);
    const t = nat - (busy ? 6 : 0) - (sleep ? 8 : 0);
    const lvl = nat === 20 ? 3 : t <= 4 ? 0 : t <= 7 ? 1 : t <= 9 ? 2 : 3;
    logAdd(u, 'call', `${again(prev)}${A.shortName(who)}${doing ? ` (${doing.slice(0, 40)})` : ''}: ${nat} — ${CALL_OUT[lvl]}`);
    return { who, nat, lvl, t: CALL_OUT[lvl] };
}
export const BEAT_OUT = { later: 'вслух почти ничего — внутри сносит, прорвётся позже', low: 'вслух тише, чем ждёшь, — внутри в полный рост', mid: 'как в характере', high: 'сильнее, чем ждёшь', burst: 'прорвало — то, что обычно прячет' };
// 1.10: кубик решает, сколько видно снаружи. Раньше модели уходило «сдержался — внешне почти ничего» и «тише, чем ждёшь» —
// и она выключала чувство совсем: так сухо вышла почти половина сильных моментов. Теперь прямо: внутри — в полный размер.
const BEAT_SAY = {
    later: 'вслух почти ничего, слова застряли, а внутри сносит: разверни это в мыслях на абзац-два, в руках и взгляде видно; вслух прорвётся позже',
    low: 'отвечает тише, чем ждёшь: руками и взглядом больше, чем словами; внутри — в полный рост, на абзац-два мыслей',
    mid: 'как в характере и в полную силу — и вслух, и в голове',
    high: 'сильнее, чем ждёшь, — вслух, телом и в голове',
    burst: 'прорвало: вслух выходит то, что обычно прячет, — целиком, не одной фразой',
};
/** Нежнятинка, огонь или близость в сцене — отмалчиваться не с чего: сдвиг вверх, «почти ничего» не выпадает. */
function warmShift() {
    try {
        if (toneGet('tender') >= 40 || toneGet('passion') >= 40) return 5;
        const b = moodBrief();
        if (b.intim || (b.bond && b.bond.tone?.id !== 'apart')) return 5;
    } catch { /* */ }
    return 0;
}
function beatRoll(u, who, what, prev = null) {
    const nat = d20(prev?.nat);
    const up = warmShift();
    const t = Math.min(nat + up, nat === 20 ? 20 : 19);
    const k = t <= 3 ? 'later' : t <= 8 ? 'low' : t <= 15 ? 'mid' : t <= 19 ? 'high' : 'burst';
    const s = M();
    if (prev) s.later = s.later.filter(x => !(x.what === what && A.sameName(x.who, who)));   // прошлый бросок отложил это «на потом» — больше не держит
    if (k === 'later') s.later.push({ who, what, from: prev ? u + 1 : A.chatArr().length, n: 2 + (nat % 3) });
    logAdd(u, 'beat', `${again(prev)}${A.shortName(who)} на «${what}»: ${nat}${up ? ` +${up}` : ''} — ${BEAT_OUT[k]}`);
    return { who, what, nat, k, t: BEAT_OUT[k], ...(up ? { up } : {}) };
}
export const CUE_OUT = ['ничего не всплыло — пусто, только тень знакомого', 'смутный обрывок — ощущение, запах или звук', 'ясный кусок — короткая сцена из прошлого', 'яркое воспоминание целиком'];
function cueRoll(u, who, what, prev = null) {
    const nat = d20(prev?.nat);
    const lvl = nat <= 10 ? 0 : nat <= 15 ? 1 : nat <= 19 ? 2 : 3;
    logAdd(u, 'mem', `${again(prev)}${A.shortName(who)} — «${what}»: ${nat} — ${CUE_OUT[lvl]}`);
    return { who, what, nat, lvl, t: CUE_OUT[lvl] };
}

function joinNote(rec) {
    if (!rec) return [];
    const out = [];
    if (rec.call) out.push(`[Дозвон — кубик Life: ${A.shortName(rec.call.who)} — ${rec.call.t}.${rec.call.lvl < 2 ? ` В этом ответе от ${genderOf(rec.call.who) === 'f' ? 'неё' : 'него'} ни слова: гудки, сброс или «абонент недоступен» — по эпохе.` : ''}]`);
    if (rec.beat) out.push(`[Реакция — кубик Life: ${A.shortName(rec.beat.who)} на «${rec.beat.what}» — ${BEAT_SAY[rec.beat.k] || rec.beat.t}. Что именно чувствует — по характеру; кубик решает только, сколько видно снаружи и когда.]`);
    if (rec.cue) out.push(`[Память — кубик Life: у ${A.shortName(rec.cue.who)} зацепка «${rec.cue.what}» — ${rec.cue.t}. Что именно — реши по ${genderOf(rec.cue.who) === 'f' ? 'её прошлому и тому, что она' : 'его прошлому и тому, что он'} уже помнит; не больше, чем выпало.]`);
    return out;
}

/** Отложенные реакции: сдержался — прорывается через 2–4 его ответа. */
function laterNote(type, consume) {
    const s = M();
    if (!s.later.length || type === 'quiet' || type === 'impersonate') return '';
    const L = A.chatArr().length;
    const due = s.later.filter(x => L - x.from >= x.n * 2);
    if (!due.length) return '';
    if (consume && type !== 'swipe' && type !== 'regenerate') { s.later = s.later.filter(x => !due.includes(x)); A.saveMeta(); }
    return `[Отложенная реакция (кубик Life): ${due.map(x => `${A.shortName(x.who)} всё это время держал в себе «${x.what}» — сейчас прорывается`).join('; ')}.]`;
}

/** Всё, что кубики решили на этот ответ, — в конец промпта. */
export function luckPrompt(type, consume = false) {
    try {
        if (!luckOn() || !A.hasChat() || ['quiet', 'impersonate', 'continue'].includes(type)) return '';
        const out = [];
        const f = fightNote(fightRec(type));
        if (f) out.push(f);
        const u = userIndexFor(type);
        if (u >= 0) out.push(...joinNote(M().roll[`join:${postKey(u)}`]));
        const l = laterNote(type, consume);
        if (l) out.push(l);
        return out.join('\n');
    } catch (e) { console.warn('[Life] кубики', e); return ''; }
}

/** Для редактора «Вкуса»: что решил кубик на ход после поста u (это не «за игрока»). */
export function luckFor(u) {
    try {
        const out = [];
        const f = M().roll[`fight:${postKey(u)}`];
        if (f?.ex?.length) out.push(...f.ex.filter(x => x.tier).map(x => exchangeLine(x, A.shortName)));
        const r = A.riskLine?.(u);
        if (r) out.push(r);
        // 0.93: исход «Силы» на её пост — тоже кубик, «Вкус» не уберёт его как «за игрока»
        try { const p = globalThis.HedyPower?.line?.(u); if (p) out.push(p); } catch { /* */ }
        return out.join('; ');
    } catch { return ''; }
}

// ───────────── под её постом ─────────────

const answered = (u) => A.chatArr().slice(u + 1).some(m => m && !m.is_user && !m.is_system);
/** Что выпало на её пост: [{ id, t: [строки], sub }]; id — что перебрасывать. */
function luckItems(u) {
    const s = M();
    const key = postKey(u);
    const out = [];
    const f = s.roll[`fight:${key}`];
    if (f?.ex?.length) out.push({ id: 'fight', t: f.ex.map(x => `⚔ ${exchangeLine(x, A.shortName)}`), sub: '' });
    if (f?.chase) out.push({ id: 'fight', t: [`🏃 ${chaseLine(f.chase)}`], sub: `выпало ${f.chase.nat}` });
    const j = s.roll[`join:${key}`];
    if (j?.call) out.push({ id: 'call', t: [`📞 ${A.shortName(j.call.who)}: ${j.call.t}`], sub: `выпало ${j.call.nat}` });
    // 1.17.1: слова — нынешние: у бросков до 1.10 в записи лежит «внешне почти ничего», а модели уже уходит другое
    if (j?.beat) out.push({ id: 'beat', t: [`💥 ${A.shortName(j.beat.who)}: ${BEAT_OUT[j.beat.k] || j.beat.t}`], sub: `на «${j.beat.what}» · выпало ${j.beat.nat}${j.beat.up ? ` +${j.beat.up}` : ''}` });
    if (j?.cue) out.push({ id: 'cue', t: [`🧩 ${A.shortName(j.cue.who)}: ${j.cue.t}`], sub: `на «${j.cue.what}» · выпало ${j.cue.nat}` });
    const pre = `trig:${key}:`;
    const trigs = Object.entries(s.roll).filter(([k, r]) => k.startsWith(pre) && (r.shift || r.re));
    // бросок лежит, а слово триггером уже не считается («девять» в обычной речи, до 1.11) — модели он не уходит
    const hits = trigs.length ? A.trigHits?.(u) : null;
    for (const [k, r] of trigs) {
        const at = k.indexOf(':', pre.length);
        const who = k.slice(pre.length, at), word = k.slice(at + 1);
        if (hits && !hits.some(h => String(h.word || '').toLowerCase() === word && A.sameName(h.who, who))) continue;
        out.push({ id: `trig:${who}:${word}`, trig: k, t: [`🧠 ${A.shortName(who)}: ${TRIG_OUT[r.shift] || 'как обычно'}`], sub: `на «${word}» · выпало ${r.nat}` });
    }
    return out;
}
export const luckLines = (u) => luckItems(u).flatMap(x => x.t);
/** Перебросить есть смысл, пока ответ можно свайпнуть: после её поста пусто или один ответ. */
const canRe = (u) => { const L = A.chatArr().slice(u + 1).filter(m => m && !m.is_system); return !L.length || (L.length === 1 && !L[0].is_user); };
/** Новый бросок на пост u: id — 'beat', 'call', 'cue', 'fight' или 'trig:…'. → вышло ли. */
export function luckReroll(u, id) {
    const s = M();
    const key = postKey(u);
    const j = s.roll[`join:${key}`];
    if (id === 'beat' && j?.beat) j.beat = beatRoll(u, j.beat.who, j.beat.what, j.beat);
    else if (id === 'call' && j?.call) j.call = callRoll(u, j.call.who, j.call);
    else if (id === 'cue' && j?.cue) j.cue = cueRoll(u, j.cue.who, j.cue.what, j.cue);
    else if (id === 'fight') {
        const f = s.roll[`fight:${key}`];
        const st = A.fightAt?.(u) || null;   // расстановка — какой была до ответа
        if (f?.chase) { f.chase = dash(st, f.chase); logAdd(u, 'chase', `переброс — ${chaseLine(f.chase)}`); }
        else {
            const ex = f?.ex && st ? swing(u, st) : [];
            if (!ex.length) return false;
            f.ex = ex;
            for (const x of ex) logAdd(u, 'fight', `переброс — ${exchangeLine(x, A.shortName)}`);
        }
    } else {
        const it = luckItems(u).find(x => x.id === id && x.trig);
        const r = it && s.roll[it.trig];
        if (!r) return false;
        r.nat = d20(r.nat);
        r.shift = trigShift(r.nat + (r.mod ?? 3));
        r.re = true;   // «как обычно» после переброса тоже показываем
        const [who, ...w] = it.trig.slice(`trig:${key}:`.length).split(':');
        logAdd(u, 'trig', `переброс — ${trigSay(who, w.join(':'), r)}`);
    }
    A.saveMeta();
    return true;
}
const openSet = new Set();
let fresh = '';   // только что переброшенная строка — подсветить один раз
function cardHtml(id, items) {
    const re = canRe(id);
    const row = (x) => `<div class="lf-luck-row${fresh === `${id}|${x.id}` ? ' hit' : ''}"><div>${x.t.map(l => `<div>${esc(l)}</div>`).join('')}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</div>${re ? `<button data-act="lk-re" data-mes="${id}" data-k="${esc(x.id)}" title="Перебросить" aria-label="Перебросить">🎲</button>` : ''}</div>`;
    return `<div class="lf-luck-card">${items.map(row).join('')}${re ? `<small class="lf-luck-tip">🎲 — перебросить. ${answered(id) ? 'Ответ уже написан — свайпни его, и он сыграет новое.' : 'Ответ сыграет то, что выпало последним.'}</small>` : ''}</div>`;
}
export function paintLuck(el, id) {
    const old = el.querySelector(':scope .lf-luck');
    const m = A.chatArr()[id];
    const items = m?.is_user && luckOn() ? luckItems(id) : [];
    if (!items.length) { old?.remove(); return; }
    const n = items.reduce((a, x) => a + x.t.length, 0);
    const hide = luckShowAfter() && !answered(id) && M().seen !== postKey(id);
    const html = hide
        ? `<div class="lf-luck lf-own hid"><button class="lf-luck-chip" data-act="lk-peek" data-mes="${id}">🎲 кубики брошены — узнаешь из ответа</button></div>`
        : `<div class="lf-luck lf-own"><button class="lf-luck-chip" data-act="lk-open" data-mes="${id}">🎲 ${esc(items[0].t[0])}${n > 1 ? ` · ещё ${n - 1}` : ''}</button>${openSet.has(id) ? cardHtml(id, items) : ''}</div>`;
    const sig = A.hash(html.replace('lf-luck-row hit', 'lf-luck-row'));
    if (old && old.dataset.sig === sig) return;
    old?.remove();
    const host = el.querySelector('.mes_block') || el;
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const node = tmp.firstElementChild;
    if (old) node.classList.add('still');
    if (fresh.startsWith(`${id}|`)) fresh = '';
    node.dataset.sig = sig;
    const anchor = host.querySelector(':scope > .mes_text');
    if (anchor) anchor.after(node); else host.append(node);
}
export function luckClick(act, el) {
    if (!act.startsWith('lk-')) return false;
    const c = cfg();
    if (act === 'lk-open') { const i = Number(el.dataset.mes); if (openSet.has(i)) openSet.delete(i); else openSet.add(i); A.paintSoon?.(); return true; }
    if (act === 'lk-peek') { const i = Number(el.dataset.mes); M().seen = postKey(i); openSet.add(i); A.saveMeta(); A.paintSoon?.(); return true; }
    if (act === 'lk-re') {
        const i = Number(el.dataset.mes), id = String(el.dataset.k || '');
        if (canRe(i)) {
            if (luckReroll(i, id)) { fresh = `${i}|${id}`; A.updatePrompt?.(); A.render?.(); }
            else A.toast?.('info', 'Бой уже кончился — перебросить нечего', '🎲 Кубики', { timeOut: 3000 });
        }
        A.paintSoon?.();
        return true;
    }
    if (act === 'lk-k') { const k = el.dataset.k; if (KINDS[k]) c[k] = !(c[k] !== false); }
    if (act === 'lk-show') c.show = c.show === 'now' ? 'after' : 'now';
    if (act === 'lk-on') c.on = !(c.on !== false);
    if (act === 'lk-clear' && globalThis.confirm?.('Стереть ленту бросков этого чата?')) M().log = [];
    A.saveSettings(); A.saveMeta(); A.updatePrompt?.(); A.render?.(); A.paintSoon?.();
    return true;
}
export function luckRecs(i) {
    const m = A.chatArr()[i];
    if (!m?.is_user) return [];
    return luckLines(i).map((t, k) => ({ id: `luck${k}`, g: 'Кубики', icon: 'dice', t }));
}

/** Трекер 🎲: настройки и лента бросков. */
export function luckHtml() {
    const c = cfg();
    const log = M().log.slice(-40).reverse();
    const chip = (act, on, label, k = '') => `<button class="lf-chip${on ? ' on' : ''}" data-act="${act}"${k ? ` data-k="${k}"` : ''}>${label}</button>`;
    return `<div class="lf-luck-page">
        <div class="lf-chips wrap">${chip('lk-on', c.on !== false, c.on !== false ? '🎲 кубики включены' : 'кубики выключены')}${chip('lk-show', c.show !== 'now', c.show !== 'now' ? 'исход — после ответа' : 'исход — сразу')}</div>
        <div class="lf-chips wrap sm">${Object.entries(KINDS).map(([k, l]) => chip('lk-k', c[k] !== false, l, k)).join('')}</div>
        ${A.sec ? A.sec('Лента бросков', log.length ? `${log.length}` : '') : ''}
        ${log.length ? `<div class="lf-luck-log">${log.map(x => `<div><i>#${x.mes ?? '—'}</i><b>${esc(KINDS[x.kind] || (x.kind === 'risk' ? 'шанс' : x.kind))}</b><span>${esc(x.t)}</span></div>`).join('')}</div>` : '<div class="lf-hint">Бросков ещё не было. Они появятся сами: в драке, в погоне, когда звонишь, когда срабатывает триггер…</div>'}
        ${log.length ? `<button class="lf-btn ghost small" data-act="lk-clear">Стереть ленту</button>` : ''}
    </div>`;
}
export const luckState = () => { try { const s = M(); return `${s.log.length}:${s.log[s.log.length - 1]?.at || 0}:${JSON.stringify(cfg())}`; } catch { return ''; } };
