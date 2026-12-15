// 🎂 Возраст по дате рождения и знак зодиака (1.6) — по мотивам проверки возраста и знака по дате рождения
// TavernOS HUD (alewwi), код свой; см. NOTICE-HUD.md. Её выбор 15.12 — пп. 13–14.
// Даты рождения — общие на мир (настройки): вписать руками или «Найти по лорбукам» (умная модель). Возраст Life считает
// на дату истории сама — в 1943-м и в 2024-м он разный. Летописец замечает, когда в посте назван чей-то возраст;
// не сходится с датой — под постом «⚠ возраст»: «по дате» (поправить фразу), «как в посте» (сдвинуть год), «не трогать».

import { str, arr, mount } from './hudkit.js';

let A = null;
export function initBorn(api) { A = api; }
const esc = (v) => A.esc(v);

function cfg() {
    const s = A.settings();
    if (!s.born || typeof s.born !== 'object') s.born = {};
    const c = s.born;
    if (!c.list || typeof c.list !== 'object') c.list = {};   // имя → «ДД.ММ.ГГГГ» | «ДД.ММ»
    if (c.on === undefined) c.on = true;
    if (c.feed === undefined) c.feed = true;
    return c;
}
const on = () => !!A && A.settings().enabled !== false && cfg().on !== false;
function M() {
    const cm = A.chatMeta();
    if (!cm.born || typeof cm.born !== 'object') cm.born = {};
    if (!cm.born.flags || typeof cm.born.flags !== 'object') cm.born.flags = {};   // пост → [{ who, said, real, q }]
    return cm.born;
}

/** «ДД.ММ.ГГГГ», «ГГГГ-ММ-ДД», «ДД.ММ» → { d, m, y|null }. */
export function parseDob(t) {
    t = String(t || '').trim();
    let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) return { d: +m[3], m: +m[2], y: +m[1] };
    m = t.match(/^(\d{1,2})[.\/](\d{1,2})(?:[.\/](\d{4}))?$/);
    if (m) return { d: +m[1], m: +m[2], y: m[3] ? +m[3] : null };
    return null;
}
export function ageAt(dob, date) {
    if (!dob?.y || !date || isNaN(date)) return null;
    let a = date.getFullYear() - dob.y;
    if (date.getMonth() + 1 < dob.m || (date.getMonth() + 1 === dob.m && date.getDate() < dob.d)) a--;
    return a >= 0 && a < 200 ? a : null;
}
const SIGNS = [['Козерог', '♑', 1, 19], ['Водолей', '♒', 2, 18], ['Рыбы', '♓', 3, 20], ['Овен', '♈', 4, 19], ['Телец', '♉', 5, 20], ['Близнецы', '♊', 6, 20],
    ['Рак', '♋', 7, 22], ['Лев', '♌', 8, 22], ['Дева', '♍', 9, 22], ['Весы', '♎', 10, 22], ['Скорпион', '♏', 11, 21], ['Стрелец', '♐', 12, 21], ['Козерог', '♑', 12, 31]];
/** Знак по дню и месяцу: [имя, значок]. */
export function zodiac(d, m) {
    for (const [n, g, mm, last] of SIGNS) if (m === mm && d <= last) return [n, g];
    const nxt = SIGNS.find(x => x[2] === m + 1) || SIGNS[0];
    return [nxt[0], nxt[1]];
}
const storyDate = () => { const d = A.parseDate?.(A.worldState()?.timestamp?.story_date); return d && !isNaN(d) ? d : null; };
const dobOf = (who) => { const c = cfg(); const k = Object.keys(c.list).find(n => A.sameName(n, who)); return k ? parseDob(c.list[k]) : null; };

/** Строка о человеке: «31 год · ♓ Рыбы · ДР 14.03». */
export function bornLine(who) {
    const dob = dobOf(who);
    if (!dob) return '';
    const age = ageAt(dob, storyDate());
    const [sign, g] = zodiac(dob.d, dob.m);
    return [age !== null ? `${age} ${A.plural ? A.plural(age, 'год', 'года', 'лет') : 'лет'}` : '', `${g} ${sign}`, `ДР ${String(dob.d).padStart(2, '0')}.${String(dob.m).padStart(2, '0')}${dob.y ? `.${dob.y}` : ''}`].filter(Boolean).join(' · ');
}

// ───────────── Летописец ─────────────

const RULE = `
ages — если в посте ПРЯМО назван чей-то возраст (числом или словами: «мне двадцать пять», «ей уже тридцать»): [{"who":"чей","age":число,"q":"фраза из поста дословно, 3-10 слов"}]. Иначе [].`;

export function bornChron() {
    if (!on() || !A.hasChat() || !Object.keys(cfg().list).length) return null;
    return { key: '"ages": []', rule: RULE, tokens: 40, input: '' };
}

export function bornAfterPost(i, j) {
    if (!on()) return;
    const f = M().flags;
    delete f[i];
    const d = storyDate();
    const out = [];
    for (const r of arr(j?.ages).slice(0, 4)) {
        const who = A.canonName(str(r?.who, 50));
        const said = Math.round(Number(r?.age));
        if (!who || !Number.isFinite(said)) continue;
        const real = ageAt(dobOf(who), d);
        if (real !== null && Math.abs(real - said) >= 1) out.push({ who, said, real, q: str(r?.q, 140) });
    }
    if (out.length) f[i] = out;
    A.saveMeta();
}

export function paintBorn(el, id) {
    const l = on() ? (M().flags[id] || []).filter(x => !x.off) : [];
    if (!l.length) { mount(el, 'lf-born', '', A.hash); return; }
    mount(el, 'lf-born', `<div class="lf-born lf-own">${l.map((x, n) => `<div class="lf-born-r">⚠ <b>возраст ${esc(A.shortName(x.who))}</b>: в посте ${x.said}, по дате рождения ${x.real}
        <button class="lf-chip" data-act="born-fix" data-mes="${id}" data-n="${n}">по дате</button><button class="lf-chip" data-act="born-keep" data-mes="${id}" data-n="${n}">как в посте</button><button class="lf-link" data-act="born-no" data-mes="${id}" data-n="${n}">не трогать</button></div>`).join('')}</div>`, A.hash);
}

// ───────────── модели ─────────────

export function bornPrompt(type) {
    if (!on() || !cfg().feed || !A.hasChat() || type === 'quiet' || type === 'impersonate') return '';
    const d = storyDate();
    if (!d) return '';
    const here = [A.ctx().name1, ...(A.worldState().scene?.characters_present || [])].map(A.canonName).filter(Boolean);
    const rows = [];
    let soon = '';
    for (const [n, raw] of Object.entries(cfg().list)) {
        if (!here.some(h => A.sameName(h, n))) continue;
        const dob = parseDob(raw);
        if (!dob) continue;
        const age = ageAt(dob, d);
        if (age !== null) rows.push(`${A.shortName(n)} — ${age}`);
        const next = new Date(d.getFullYear(), dob.m - 1, dob.d);
        const days = Math.round((next - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
        if (days >= 0 && days <= 3) soon = `${days === 0 ? 'сегодня' : days === 1 ? 'завтра' : `через ${days} дня`} день рождения у ${A.shortName(n)}`;
    }
    if (!rows.length && !soon) return '';
    if (!soon && A.chatArr().length % 8 !== 0) return '';
    return `[Возраст на дату истории (по датам рождения): ${rows.join(', ')}${soon ? `; ${soon}` : ''}. Не путай возраст.]`;
}

// ───────────── вид и правка ─────────────

export function bornHtml(who) {
    if (!on()) return '';
    const name = A.canonName(who);
    const c = cfg();
    const k = Object.keys(c.list).find(n => A.sameName(n, name));
    const line = bornLine(name);
    return `${A.sec('Возраст и знак', line ? '' : 'дата рождения не вписана')}<div class="lf-born-p">${line ? `<b>🎂 ${esc(line)}</b>` : ''}
        <div class="lf-inline"><input type="text" data-in="born-d" data-who="${esc(name)}" value="${esc(k ? c.list[k] : '')}" placeholder="ДД.ММ.ГГГГ"><button class="lf-btn small" data-act="born-set" data-who="${esc(name)}">${A.icon('check')}</button><button class="lf-btn small ghost" data-act="born-find">${A.icon('sparkles')} Найти по лорбукам</button></div></div>`;
}

async function findAll() {
    const cast = [A.canonName(A.ctx().name1), ...A.groupMembers().map(A.canonName)].filter(Boolean);
    const sys = 'Найди даты рождения персонажей по лорбукам, карточкам и канону мира. Только то, что прямо сказано или однозначно следует (год из «родился в 1917-м» + день, если есть). Не выдумывай. JSON: {"born":[{"who":"имя","date":"ДД.ММ.ГГГГ или ДД.ММ","src":"откуда"}]}';
    const j = await (A.askFillJson || A.askJson)([{ role: 'system', content: sys }, { role: 'user', content: `Персонажи: ${cast.join(', ')}` }], 1200, { check: (x) => Array.isArray(x?.born), what: 'Даты рождения' }, { world: true });
    let n = 0;
    for (const r of arr(j.born)) {
        const who = A.canonName(str(r?.who, 50));
        const d = str(r?.date, 12);
        if (!who || !parseDob(d)) continue;
        const c = cfg();
        const k = Object.keys(c.list).find(x => A.sameName(x, who));
        if (k && c.list[k]) continue;
        c.list[k || who] = d; n++;
    }
    A.saveSettings();
    return n;
}

export async function bornClick(act, el) {
    if (!act.startsWith('born-')) return false;
    const c = cfg();
    const f = M().flags;
    const i = Number(el.dataset.mes), n = Number(el.dataset.n);
    const x = f[i]?.[n];
    switch (act) {
        case 'born-set': {
            const who = el.dataset.who;
            const v = el.parentElement?.querySelector('[data-in="born-d"]')?.value?.trim() || '';
            const k = Object.keys(c.list).find(nm => A.sameName(nm, who)) || who;
            if (!v) delete c.list[k]; else if (parseDob(v)) c.list[k] = v; else { A.toast('warning', 'Дата — ДД.ММ.ГГГГ или ДД.ММ', '🎂'); return true; }
            A.saveSettings(); break;
        }
        case 'born-find': { const k = await A.withBusy(el, () => findAll(), 'Ищу…'); A.toast(k ? 'success' : 'info', k ? `Нашла дат: ${k}` : 'Новых дат не нашлось', '🎂'); break; }
        case 'born-fix': if (x) { try { await A.withBusy(el, () => A.rewriteFor(i, x.q, x.who, `возраст ${A.shortName(x.who)} — ${x.real} (по дате рождения), а не ${x.said}`), 'Правлю…'); x.off = true; } catch (e) { A.toast('warning', esc(String(e?.message || e)), '🎂 Возраст'); } } break;
        case 'born-keep': if (x) { const k = Object.keys(c.list).find(nm => A.sameName(nm, x.who)); const dob = k ? parseDob(c.list[k]) : null; if (dob?.y) { dob.y += x.real - x.said; c.list[k] = `${String(dob.d).padStart(2, '0')}.${String(dob.m).padStart(2, '0')}.${dob.y}`; A.saveSettings(); } x.off = true; } break;
        case 'born-no': if (x) x.off = true; break;
        default: return false;
    }
    A.saveMeta(); A.updatePrompt?.(); A.paintSoon?.(); A.render?.();
    return true;
}

export function bornInbox() {
    if (!on()) return [];
    const out = [];
    for (const [i, l] of Object.entries(M().flags)) for (const x of l) if (!x.off) out.push({ id: `born:${i}:${x.who}`, ico: '🎂', t: `Возраст ${A.shortName(x.who)}: в посте ${x.said}, по дате ${x.real}`, mes: Number(i) });
    return out.slice(-4);
}
