// Знакомства. Кто кого знает в лицо, кто о ком только слышал, а кто видит впервые. По умолчанию свои считаются
// знакомыми — отмечается обратное: «не знакомы» и «только слышал». Пока такие двое в одной сцене, модель держит
// их незнакомцами (не знают имён и прошлого друг друга); встретились — Летописец отмечает знакомство сам.
// Расставить можно тапом, или дать умной модели пройти по своду истории, карточкам и «Людям».
// 1.1: у «только слышал» — откуда (по ТВ, со слов Баки); и первое впечатление при встрече: каким один показался
// другому — ярлык, мысль его глазами, оценка от −3 до +3. Пишет Летописец в посте знакомства (пары из «Не знакомы»
// и новые лица); твоей персоне впечатлений не пишет — она твоя. Модель держит свежее впечатление 40 постов, пока
// оба в сцене; в карточке оно остаётся навсегда. По мотивам «Внутреннего мира» (sloppyvrush), код свой.

import { str, arr } from './hudkit.js';
import { soundKey } from './names.js';

let A = null;
export function initMeet(api) { A = api; }
const esc = (v) => A.esc(v);

const ST = { met: 'знакомы', heard: 'только слышал(а)', none: 'не знакомы' };
const NEXT = { met: 'heard', heard: 'none', none: 'met' };

function cfg() {
    const s = A.settings();
    if (!s.meet || typeof s.meet !== 'object') s.meet = {};
    if (s.meet.on === undefined) s.meet.on = true;
    if (s.meet.imp === undefined) s.meet.imp = true;   // 1.1: первое впечатление
    return s.meet;
}
const on = () => cfg().on !== false;

function M() {
    const cm = A.chatMeta();
    if (!cm.meet || typeof cm.meet !== 'object') cm.meet = {};
    if (!cm.meet.rel || typeof cm.meet.rel !== 'object') cm.meet.rel = {};   // «a|b» → { a, b, st, mes, src, how }
    if (!cm.meet.imp || typeof cm.meet.imp !== 'object') cm.meet.imp = {};   // 1.1: «кто>о ком» → { who, of, label, why, score, mes, src }
    return cm.meet;
}
const pk = (a, b) => [A.canonName(a) || a, A.canonName(b) || b].map(A.norm).sort().join('|');
const everyone = () => { const u = A.canonName(A.ctx().name1); return [u, ...A.groupMembers().map(A.canonName)].filter((n, k, a) => n && a.findIndex(x => A.sameName(x, n)) === k); };
const npcs = () => { try { return arr(A.peopleList?.()).map(p => p?.name).filter(Boolean).slice(0, 16); } catch { return []; } };
const same = (x, y) => A.sameName(x, y) || A.norm(x) === A.norm(y);
const canon = (n) => A.canonName(n) || n;
const ik = (who, of) => `${A.norm(canon(who))}>${A.norm(canon(of))}`;
const userNow = () => canon(A.ctx().name1);
/** Сколько постов живёт свежее впечатление в заметке модели (в карточке — всегда). */
const IMP_FRESH = 40;

/** Как двое знакомы: met | heard | none. Без записи — знакомы. */
export function meetOf(a, b) {
    try { const r = M().rel[pk(a, b)]; return r && ST[r.st] ? r.st : 'met'; } catch { return 'met'; }
}
function setRel(a, b, st, extra = {}) {
    const s = M();
    const k = pk(a, b);
    if (st === 'met' && !extra.keep) delete s.rel[k];
    else s.rel[k] = { a: A.canonName(a) || a, b: A.canonName(b) || b, st, mes: -1, src: 'me', ...extra };
}
const strangers = () => Object.values(M().rel).filter(r => r && (r.st === 'none' || r.st === 'heard'));

// ───────────── Летописец ─────────────

const RULE = `
meets — кто из строки «Не знакомы» в этом посте ВПЕРВЫЕ встретился лично или впервые узнал о другом: [{"a":"кто","b":"с кем","st":"met|heard","how":"для heard — откуда узнал, 3–8 слов («видел по ТВ», «рассказал Баки»)"}]. met — встретились и теперь знают друг друга в лицо (представились, поговорили, были в одной сцене и поняли, кто перед ними); heard — лично не виделись, но один узнал о существовании другого. Только пары из строки «Не знакомы». Нечего — [].`;

const IMP_RULE = (user) => `
imp — ПЕРВОЕ впечатление при первой встрече в ЭТОМ посте: [{"who":"кто составил впечатление","of":"о ком","label":"каким тот ему показался, 1–3 слова («смелая чудачка», «опасный тип»)","why":"что он подумал при встрече — его глазами, одна фраза","score":от -3 до 3}]. Только для тех, кто познакомился именно в этом посте: пары из «Не знакомы» или люди, которых раньше в истории не было. Впечатление ${user} не пиши — только о ${user} и между остальными. Нечего — [].`;

export function meetChron() {
    if (!A?.hasChat?.() || !on()) return null;
    const list = strangers();
    const imp = cfg().imp !== false;
    if (!list.length && !imp) return null;
    const user = A.shortName(userNow()) || 'персона';
    return {
        key: [list.length ? '"meets": []' : '', imp ? '"imp": []' : ''].filter(Boolean).join(',\n  '),
        rule: `${list.length ? RULE : ''}${imp ? IMP_RULE(user) : ''}`,
        tokens: (list.length ? 50 : 0) + (imp ? 60 : 0),
        input: list.length ? `Не знакомы: ${list.slice(-14).map(r => `${r.a} и ${r.b}${r.st === 'heard' ? ' (только слышали друг о друге)' : ''}`).join('; ')}` : '',
    };
}

/** Основа слова по звуку — одна на двух алфавитах и с запасом на падежи: «Миллер», «Миллера», «Miller» → «miler». */
const soundStem = (w) => { const k = soundKey(w).replace(/[\s-]+/g, ''); return k.slice(0, k.length >= 6 ? 5 : k.length === 5 ? 4 : 3); };
const stemCache = new Map();   // хэш текста поста → основы его слов
function stemsOf(m) {
    const t = A.plainText ? A.plainText(m.mes || '') : String(m.mes || '');
    const h = A.hash(t);
    let set = stemCache.get(h);
    if (!set) {
        set = new Set(t.split(/[^a-zA-Zа-яА-ЯёЁ]+/).filter(w => w.length >= 3).map(soundStem));
        if (stemCache.size > 3000) stemCache.clear();
        stemCache.set(h, set);
    }
    return set;
}
/** Звания и обращения — не имя: «агент» в тексте не значит, что агент Миллер уже был. */
const TITLES = new Set(['agent', 'doctor', 'dr', 'mister', 'mr', 'mrs', 'miss', 'ms', 'sergeant', 'sgt', 'captain', 'colonel', 'general', 'officer', 'nurse', 'professor', 'detective', 'director', 'lord', 'lady', 'sir', 'madam', 'uncle', 'aunt',
    'агент', 'доктор', 'мистер', 'миссис', 'мисс', 'сержант', 'капитан', 'полковник', 'генерал', 'офицер', 'медсестра', 'профессор', 'детектив', 'директор', 'лорд', 'леди', 'сэр', 'мадам', 'дядя', 'тётя', 'тетя', 'товарищ']);
/** Встречалось ли имя в чате раньше поста i: по слову имени длиной от трёх букв — на любом алфавите, в любом падеже. */
function seenBefore(name, i) {
    const all = [canon(name), A.shortName(canon(name))].join(' ').split(/\s+/).filter(w => w.replace(/[^a-zа-яё]/gi, '').length >= 3);
    const named = all.filter(w => !TITLES.has(A.norm(w).replace(/[^a-zа-я]/g, '')));
    const words = named.length ? named : all;
    const stems = [...new Set(words.map(soundStem))].filter(x => x.length >= 3);
    if (!stems.length) return true;   // не понять — не считаю новым
    const chat = A.chatArr();
    for (let k = 0; k < i && k < chat.length; k++) {
        const m = chat[k];
        if (!m || (m.is_system && !m.extra?.life)) continue;
        const set = stemsOf(m);
        if (stems.some(x => set.has(x))) return true;
    }
    return false;
}
/** Новое лицо в посте i: Летописец сам сказал «new» в people — или имени раньше в чате не было. Свои — никогда. */
function newFace(name, i, j) {
    if (everyone().some(n => same(n, name))) return false;
    if (arr(j?.people).some(p => p?.new && same(str(p?.name, 60), name))) return true;
    return !seenBefore(name, i);
}

export function meetAfterPost(i, j) {
    if (!on()) return;
    const s = M();
    let changed = false;
    // свайп: вернуть то, что поменял этот пост
    for (const [k, r] of Object.entries(s.rel)) if (r?.mes === i && r.src === 'post') { if (r.was) s.rel[k] = r.was; else delete s.rel[k]; changed = true; }
    for (const [k, x] of Object.entries(s.imp)) if (x?.mes === i && x.src === 'post') { if (x.was) s.imp[k] = x.was; else delete s.imp[k]; changed = true; }
    const metNow = [];
    for (const m of arr(j?.meets).slice(0, 4)) {
        const a = str(m?.a, 60), b = str(m?.b, 60), st = str(m?.st, 10);
        if (!a || !b || same(a, b) || !['met', 'heard'].includes(st)) continue;
        const k = pk(a, b);
        const old = s.rel[k];
        if (!old || old.st === 'met' || (old.st === 'heard' && st === 'heard')) continue;   // не из списка или нечего менять
        s.rel[k] = { a: old.a, b: old.b, st, mes: i, src: 'post', was: { ...old, was: undefined }, ...(st === 'heard' && str(m?.how, 80) ? { how: str(m.how, 80) } : {}) };
        if (st === 'met') metNow.push([old.a, old.b]);
        changed = true;
    }
    // 1.1: первое впечатление — только в посте знакомства, и не за твою персону
    if (cfg().imp !== false) {
        const user = userNow();
        for (const r of arr(j?.imp).slice(0, 4)) {
            const who = canon(str(r?.who, 60)), of = canon(str(r?.of, 60));
            const label = str(r?.label, 40).replace(/^[«"']+|[»"']+$/g, '');
            if (!who || !of || same(who, of) || same(who, user) || !label) continue;
            const met = metNow.some(([a, b]) => (same(a, who) && same(b, of)) || (same(a, of) && same(b, who)));
            if (!met && !newFace(who, i, j) && !newFace(of, i, j)) continue;
            const k = ik(who, of);
            if (s.imp[k]) continue;   // первое — это первое; вписанное руками не трогаю
            const sc = Math.round(Number(r?.score));
            s.imp[k] = { who, of, label, why: str(r?.why, 200), score: Number.isFinite(sc) ? Math.max(-3, Math.min(3, sc)) : 0, mes: i, src: 'post' };
            changed = true;
        }
    }
    if (changed) A.saveMeta();
}

/** Впечатления, где участвует name (кто о нём и он о ком). */
function impsOf(name) {
    return Object.entries(M().imp).filter(([, x]) => x && (same(x.who, name) || same(x.of, name)));
}

// ───────────── заметка модели ─────────────

export function meetPrompt(type) {
    if (!A?.hasChat?.() || !on() || type === 'quiet' || type === 'impersonate') return '';
    const list = strangers();
    const user = A.canonName(A.ctx().name1);
    const here = [user, ...(A.worldState()?.scene?.characters_present || [])].filter(Boolean);
    if (!list.length) return impPrompt(here);
    const inScene = (n) => here.some(h => same(h, n));
    let lastUser = '';
    const chat = A.chatArr();
    for (let i = chat.length - 1; i >= 0 && i >= chat.length - 3; i--) if (chat[i]?.is_user) { lastUser = A.norm(A.plainText(chat[i].mes || '')); break; }
    const named = (n) => { const w = A.norm(A.shortName(n)); return w.length >= 3 && lastUser.includes(w.length > 4 ? w.slice(0, -1) : w); };
    const both = [], name = [];
    for (const r of list) {
        const ia = inScene(r.a), ib = inScene(r.b);
        if (ia && ib) both.push(r.st === 'none' ? `${A.shortName(r.a)} и ${A.shortName(r.b)} видят друг друга впервые` : `${A.shortName(r.a)} и ${A.shortName(r.b)} лично не встречались — только слышали друг о друге${r.how ? ` (${r.how})` : ''}`);
        else if (r.st === 'none' && ia !== ib) { const inn = ia ? r.a : r.b, out = ia ? r.b : r.a; if (named(out) && !same(inn, user)) name.push(`для ${A.shortName(inn)} «${A.shortName(out)}» — незнакомое имя`); }
    }
    const out = [];
    if (both.length) out.push(`[Не знакомы: ${both.slice(0, 4).join('; ')}. Незнакомые не знают имён, прошлого и привычек друг друга: присматриваются, знакомятся или держатся в стороне; знание появляется только из того, что сказано и видно в сцене.]`);
    if (name.length) out.push(`[${name.slice(0, 3).join('; ')}: не узнаёт, может переспросить, кто это.]`);
    const imp = impPrompt(here);
    if (imp) out.push(imp);
    return out.join('\n');
}

/** Свежие первые впечатления тех, кто сейчас в сцене вдвоём. */
function impPrompt(here) {
    if (cfg().imp === false) return '';
    const last = A.chatArr().length - 1;
    const user = userNow();
    const inScene = (n) => here.some(h => same(h, n));
    const rows = Object.values(M().imp).filter(x => x && !same(x.who, user) && inScene(x.who) && inScene(x.of) && (x.src === 'me' || last - (x.mes ?? -999) <= IMP_FRESH))
        .slice(-3).map(x => `${A.shortName(x.who)} — от ${A.shortName(x.of)}: «${x.label}»${x.why ? `; ${x.why}` : ''}`);
    return rows.length ? `[Первое впечатление (знакомство свежее — держит его в голове, пока сам не убедится в обратном): ${rows.join(' | ')}]` : '';
}

// ───────────── вид: Персонаж → Жизнь → Психика ─────────────

export function meetHtml(who) {
    if (!on()) return '';
    const name = A.canonName(who);
    const pool = [...everyone(), ...npcs()].filter((n, k, a) => a.findIndex(x => same(x, n)) === k && !same(n, name));
    if (!pool.length) return '';
    const odd = pool.filter(n => meetOf(name, n) !== 'met').length;
    const imps = impsOf(name);
    return `${A.sec('Знакомства', odd ? `не знаком(а) с ${odd}` : 'знает всех')}
    <div class="lf-meet">${pool.map(n => { const st = meetOf(name, n); const how = st === 'heard' ? M().rel[pk(name, n)]?.how : ''; return `<button class="lf-meet-p ${st}" data-act="mt-tog" data-a="${esc(name)}" data-b="${esc(n)}" title="тап — сменить">${A.ava(n, 'xs')}<span><b>${esc(A.shortName(n))}</b><small>${ST[st]}${how ? ` · ${esc(how)}` : ''}</small></span></button>`; }).join('')}</div>
    <div class="lf-chips wrap"><button class="lf-chip" data-act="mt-fill">${A.icon('book')} Расставить по истории</button></div>
    <div class="lf-hint">Тап по человеку — «знакомы → только слышал(а) → не знакомы». Встретятся в сцене — Летописец отметит сам.</div>
    ${cfg().imp !== false ? `${A.sec('Первое впечатление', imps.length ? String(imps.length) : '')}
    ${imps.length ? `<div class="lf-imp">${imps.map(([k, x]) => impRow(k, x)).join('')}</div>` : '<div class="lf-empty small">Появится само, когда он с кем-то познакомится в сцене.</div>'}
    <div class="lf-chips wrap"><button class="lf-chip" data-act="mt-imp-new" data-a="${esc(name)}">${A.icon('plus')} Вписать впечатление</button></div>` : ''}`;
}

const scoreTxt = (n) => (n > 0 ? `+${n}` : String(n || 0));
function impRow(k, x) {
    return `<div class="lf-imp-r s${x.score > 0 ? 'p' : x.score < 0 ? 'n' : 'z'}">
        <div class="lf-imp-h">${A.ava(x.who, 'xs')}<span class="lf-imp-n"><b>${esc(A.shortName(x.who))}</b> → ${esc(A.shortName(x.of))}</span><em class="lf-imp-sc">${esc(scoreTxt(x.score))}</em></div>
        <div class="lf-imp-l">«${esc(x.label)}»</div>${x.why ? `<div class="lf-imp-w">${esc(x.why)}</div>` : ''}
        <div class="lf-imp-a">${x.mes >= 0 ? `<button class="lf-chip" data-act="jump" data-mes="${x.mes}">#${x.mes}</button>` : ''}<button class="lf-chip" data-act="mt-imp-edit" data-k="${esc(k)}">${A.icon('pencil')}</button><button class="lf-chip" data-act="mt-imp-del" data-k="${esc(k)}">${A.icon('x')}</button></div>
    </div>`;
}

/** 1.1: карточка NPC в «Людях» — знаком ли он с твоей персоной, откуда слышал, первые впечатления. */
export function meetNpcHtml(name) {
    if (!on() || !A?.hasChat?.()) return '';
    const user = userNow();
    const st = meetOf(name, user);
    const how = st === 'heard' ? M().rel[pk(name, user)]?.how : '';
    const imps = cfg().imp !== false ? impsOf(name) : [];
    if (st === 'met' && !imps.length) return '';
    return `${A.sec('Знакомство', st === 'met' ? 'знакомы' : ST[st])}
    ${st !== 'met' ? `<div class="lf-npc-p">${esc(A.shortName(name))} и ${esc(A.shortName(user))}: ${esc(ST[st])}${how ? ` — ${esc(how)}` : ''}</div>` : ''}
    ${imps.length ? `<div class="lf-imp">${imps.map(([k, x]) => impRow(k, x)).join('')}</div>` : ''}`;
}

function impSheet(k, a = '') {
    const x = k ? M().imp[k] : null;
    const pool = [...everyone(), ...npcs()].filter((n, idx, arr2) => arr2.findIndex(y => same(y, n)) === idx);
    const user = userNow();
    const who = x?.who || a || pool.find(n => !same(n, user)) || '';
    const of = x?.of || (same(who, user) ? pool.find(n => !same(n, user)) : user) || '';
    const opts = (cur, noUser) => pool.filter(n => !noUser || !same(n, user)).map(n => `<option value="${esc(n)}" ${same(n, cur) ? 'selected' : ''}>${esc(A.shortName(n))}</option>`).join('');
    return `<div class="lf-form">
        <div class="lf-row2"><div class="lf-field"><label>Кто</label><select data-in="mt-who">${opts(who, true)}</select></div><div class="lf-field"><label>О ком</label><select data-in="mt-of">${opts(of, false)}</select></div></div>
        <div class="lf-field"><label>Каким показался (1–3 слова)</label><input data-in="mt-label" value="${esc(x?.label || '')}" maxlength="40" placeholder="опасная чудачка"></div>
        <div class="lf-field"><label>Что подумал — его глазами</label><textarea data-in="mt-why" rows="2" maxlength="200">${esc(x?.why || '')}</textarea></div>
        <div class="lf-field"><label>Оценка</label><select data-in="mt-score">${[-3, -2, -1, 0, 1, 2, 3].map(n => `<option value="${n}" ${(x?.score ?? 0) === n ? 'selected' : ''}>${scoreTxt(n)}</option>`).join('')}</select></div>
        <div class="lf-actions"><button class="lf-btn primary" data-act="mt-imp-save" data-k="${esc(k || '')}">${A.icon('check')} Сохранить</button></div>
        <div class="lf-hint">Твоей персоне впечатлений не пишу — она твоя.</div>
    </div>`;
}

const FILL = `Ты помогаешь автору литературной ролевой истории на русском. По своду истории, карточкам и списку людей назови пары, которые к текущему моменту истории НЕ знакомы лично: st "none" — ничего друг о друге не знают; "heard" — слышали друг о друге, но не встречались (how — откуда, 3–8 слов: «видел по ТВ», «со слов Баки»). Только пары из данного списка имён; тех, кто знаком, не пиши. Сомневаешься — не пиши.
Ответь только JSON: {"pairs":[{"a":"имя","b":"имя","st":"none|heard","how":""}]}`;

export async function meetClick(act, el) {
    if (!act.startsWith('mt-')) return false;
    switch (act) {
        case 'mt-tog': {
            const a = el.dataset.a, b = el.dataset.b;
            if (!a || !b) return true;
            setRel(a, b, NEXT[meetOf(a, b)]);
            break;
        }
        case 'mt-fill': {
            const cm = A.chatMeta();
            await A.withBusy(el, async () => {
                const names = [...everyone(), ...npcs()].filter((n, k, a) => a.findIndex(x => same(x, n)) === k);
                const j = await (A.askFillJson || A.askJson)([{ role: 'system', content: FILL }, { role: 'user', content: `Имена: ${names.join('; ')}` }], 1200, { check: (x) => Array.isArray(x?.pairs), what: 'Знакомства' }, { world: true });
                if (A.chatMeta() !== cm) return;
                let n = 0;
                for (const p of arr(j.pairs).slice(0, 60)) {
                    const a = names.find(x => same(x, str(p?.a, 60))), b = names.find(x => same(x, str(p?.b, 60))), st = str(p?.st, 10);
                    if (!a || !b || same(a, b) || !['none', 'heard'].includes(st)) continue;
                    const old = M().rel[pk(a, b)];
                    if (old && old.src !== 'fill') continue;   // тронутое руками или постом не переписываем
                    setRel(a, b, st, { src: 'fill', ...(st === 'heard' && str(p?.how, 80) ? { how: str(p.how, 80) } : {}) });
                    n++;
                }
                A.toast(n ? 'success' : 'info', n ? `Отмечено пар: ${n}` : 'По истории все знакомы', '✦ Знакомства', { timeOut: 3000 });
            }, 'Читаю историю…');
            break;
        }
        case 'mt-imp-new': A.openSheet(`${A.icon('handshake')} Первое впечатление`, impSheet('', el.dataset.a)); return true;
        case 'mt-imp-edit': A.openSheet(`${A.icon('handshake')} Первое впечатление`, impSheet(el.dataset.k)); return true;
        case 'mt-imp-del': delete M().imp[el.dataset.k]; break;
        case 'mt-imp-save': {
            const v = (sel) => document.querySelector(`#lf-app [data-in="${sel}"]`)?.value ?? '';
            const who = canon(v('mt-who')), of = canon(v('mt-of')), label = str(v('mt-label'), 40);
            if (!who || !of || same(who, of) || !label) { A.toast('warning', 'Нужны двое разных и ярлык', '🤝 Знакомства'); return true; }
            if (same(who, userNow())) { A.toast('info', 'Впечатления твоей персоны не веду — она твоя', '🤝 Знакомства'); return true; }
            const s = M();
            const oldK = el.dataset.k;
            const old = oldK ? s.imp[oldK] : null;
            if (oldK && oldK !== ik(who, of)) delete s.imp[oldK];
            s.imp[ik(who, of)] = { who, of, label, why: str(v('mt-why'), 200), score: Math.max(-3, Math.min(3, Math.round(Number(v('mt-score')) || 0))), mes: old?.mes ?? -1, src: 'me' };
            A.closeSheet?.();
            break;
        }
        default: return false;
    }
    A.saveMeta(); A.updatePrompt(); A.render();
    return true;
}

export function meetRecs(i) {
    const s = M();
    const out = [];
    for (const [k, r] of Object.entries(s.rel)) {
        if (r?.mes === i && r.src === 'post') out.push({ id: `mt:${k}`, g: 'Знакомства', icon: 'handshake', t: `${A.shortName(r.a)} и ${A.shortName(r.b)}: ${r.st === 'met' ? 'познакомились' : `узнали друг о друге${r.how ? ` (${r.how})` : ''}`}`, del: () => { if (r.was) s.rel[k] = r.was; else delete s.rel[k]; } });
    }
    for (const [k, x] of Object.entries(s.imp)) {
        if (x?.mes === i && x.src === 'post') out.push({ id: `mti:${k}`, g: 'Знакомства', icon: 'handshake', t: `${A.shortName(x.who)} → ${A.shortName(x.of)}: первое впечатление «${x.label}» (${scoreTxt(x.score)})`, del: () => { if (x.was) s.imp[k] = x.was; else delete s.imp[k]; } });
    }
    return out;
}

/** Трекер в Сцене: кто из присутствующих не знаком. */
export function meetSceneHtml() {
    if (!A?.hasChat?.() || !on()) return '';
    const list = strangers();
    if (!list.length) return '';
    return `<div class="lf-meet">${list.slice(-12).reverse().map(r => `<button class="lf-meet-p ${r.st}" data-act="mt-tog" data-a="${esc(r.a)}" data-b="${esc(r.b)}">${A.ava(r.a, 'xs')}${A.ava(r.b, 'xs')}<span><b>${esc(A.shortName(r.a))} и ${esc(A.shortName(r.b))}</b><small>${ST[r.st]}</small></span></button>`).join('')}</div>`;
}
export const meetCount = () => { try { return strangers().length; } catch { return 0; } };
