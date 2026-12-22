// Живые детали шире (1.6) — по мотивам «Живых деталей» TavernOS HUD (alewwi), код свой; см. NOTICE-HUD.md.
// Её выбор 15.12 — п. 12: к голоду, усталости и душу из «Внутри» добавились жажда, хмель и холод или жара —
// на улице и в помещении. И главное — частота и паузы: модель не слышит «он голоден» каждый ответ. Самое сильное
// идёт первым, слабое — реже, одно и то же не повторяется подряд, в тяжёлой сцене мелочи молчат.
// Свопы и перегенерации видят то же решение, что и первый вариант (решение привязано к номеру ответа).

import { nowStamp, mealsBook } from './chrono.js';
import { indoors } from './inout.js';

let A = null;
export function initBodyx(api) { A = api; }

export const FREQ = { rare: 4, norm: 2, often: 1 };
function cfg() {
    const s = A.settings();
    if (!s.bodyx || typeof s.bodyx !== 'object') s.bodyx = {};
    const c = s.bodyx;
    if (c.on === undefined) c.on = true;
    if (!FREQ[c.freq]) c.freq = 'norm';
    if (c.thirst === undefined) c.thirst = true;
    if (c.drunk === undefined) c.drunk = true;
    if (c.temp === undefined) c.temp = true;
    return c;
}
const on = () => !!A && A.settings().enabled !== false && cfg().on !== false;
function M() {
    const cm = A.chatMeta();
    if (!cm.bodyx || typeof cm.bodyx !== 'object') cm.bodyx = {};
    if (!cm.bodyx.sent || typeof cm.bodyx.sent !== 'object') cm.bodyx.sent = {};   // кто → { at, keys }
    return cm.bodyx;
}

const ALC = /вин[оау]|вине|виск|бурбон|скотч|пив[оа]|пенн|водк|коньяк|бренди|шампан|игрист|ром(?![а-яё])|рома(?![а-яё])|джин(?![а-яё])|текил|сидр|мартини|коктейл|абсент|ликёр|ликер|глинтвейн|саке|портвейн|самогон|настойк|граппа|кальвадос|херес|мохито|маргарит|негрони|глинт|шнапс|эль(?![а-яё])|стаут|лагер/i;
const SOFT = /безалког|0[,.]0|без алкогол|сок|чай|кофе|вода|морс|лимонад|какао|молок/i;

// средние температуры по месяцам — если в погоде нет градусов (Нью-Йорк-подобный климат, как у света)
const MONTH_T = [-1, 1, 6, 12, 18, 23, 26, 25, 21, 15, 9, 3];
function outsideT(st) {
    const atm = String(st?.scene?.atmosphere || '').toLowerCase();
    const m = atm.match(/([−-]?\d{1,2})\s*°/);
    if (m) return Number(m[1].replace('−', '-'));
    if (/лют.{0,8}мороз|трескуч|сильн.{0,6}мороз/.test(atm)) return -18;
    if (/мороз/.test(atm)) return -8;
    if (/зной|пекло|жар[аеуы]?(?![а-яё])|раскал/.test(atm)) return 33;
    if (/духот/.test(atm)) return 29;
    if (/холодн|холод(?![а-яё])|стыл/.test(atm)) return 3;
    if (/прохлад|свеж/.test(atm)) return 11;
    if (/тепл/.test(atm)) return 21;
    const d = A.parseDate?.(st?.timestamp?.story_date);
    return d && !isNaN(d) ? MONTH_T[d.getMonth()] : null;
}
const COLD_PLACE = /склад|ангар|подвал|гараж|заброш|палатк|хижин|сарай|барак|казарм|бункер|церк|собор|амбар|руин|пещер|камер[аеуы]|тюрьм|морг|холодильн/i;
const AC = /кондиционер|кондей|прохлад.{0,12}(зал|помещ|комнат)/i;
const HOT_PLACE = /кухн|бан[яи]|саун|котельн|кузн|прачечн|чердак|мансард|теплиц|душн/i;

/** { t, inside, line } — как сейчас персонажу по температуре. */
export function feelTemp(st = A.worldState()) {
    const loc = String(st?.scene?.location || '');
    const leaf = loc.split(/\s*[·・›>]\s*/).filter(Boolean).slice(-1)[0] || loc;
    const inside = !!loc && indoors(loc) !== false;
    const out = outsideT(st);
    if (out === null) return null;
    let t = out;
    if (inside) {
        const d = A.parseDate?.(st?.timestamp?.story_date);
        const year = d && !isNaN(d) ? d.getFullYear() : 2024;
        if (COLD_PLACE.test(leaf)) t = out <= 10 ? Math.max(out + 6, -4) : out - 2;
        else if (out >= 28) t = AC.test(loc) || year >= 1990 ? out - 6 : out - 1;   // кондиционеры есть не везде и не всегда
        else if (out <= 12) t = year >= 1950 ? 21 : 16;   // топят; в 40-е — экономят
        else t = Math.max(out, 19);
        if (HOT_PLACE.test(leaf)) t += 4;
    }
    let line = '';
    if (t <= -10) line = inside ? 'в помещении ледяной холод — пар изо рта' : 'на морозе пробирает до костей';
    else if (t <= 2) line = inside ? 'в помещении холодно, зябко' : 'мёрзнет — руки и уши стынут';
    else if (t <= 9 && !inside) line = 'зябко, ветер забирается под одежду';
    else if (t >= 33) line = inside ? 'в помещении нечем дышать от жары' : 'изнывает от жары, липко и тяжело';
    else if (t >= 28) line = inside ? 'в помещении душно' : 'жарко, клонит в тень';
    return { t, inside, line };
}

const DRINK = /(?<![а-яё])(?:кофе|латте|капучино|эспрессо|ча(?:й|я|ю|ем|ёк)|какао|вод[аыуе]|водой|минералк|сок(?:а|ом|у)?|молок|лимонад|морс|компот|кол[аыу]|содов|бульон|суп|шоколад[а-яё]* напит|напит|протеинов)/i;
const minAgo = (now, r) => (r.key === now.key && Number.isFinite(r.min) && Number.isFinite(now.min) ? now.min - r.min : null);

/** Добавки к телу: [{ k, w, t }] — w 1…3 (сила), t — что сказать модели. */
export function bodyxExtra(who, fem = false) {
    if (!on()) return [];
    const c = cfg();
    const now = nowStamp();
    const out = [];
    const g = (m, f) => (fem ? f : m);
    let book = null;
    try { book = mealsBook().find(p => A.sameName(p.who, who)); } catch { /* */ }
    const ft = c.temp || c.thirst ? feelTemp() : null;
    if (c.thirst && now && Number.isFinite(now.min) && now.min >= 7 * 60) {
        // 1.11: «кофе с бутербродом» записано едой — а он только что пил: через десять минут ему снова «хотелось пить»
        const drinks = (book?.today || []).filter(r => (r.kind === 'drink' || DRINK.test(r.what)) && !ALC.test(r.what));
        const last = drinks.slice(-1)[0];
        const ago = last ? minAgo(now, last) : (book ? now.min - 7 * 60 : null);
        const lim = ft && ft.t >= 28 ? 180 : 300;
        if (ago !== null && ago >= lim) out.push({ k: 'thirst', w: ago >= lim * 2 ? 3 : 2, t: ago >= lim * 2 ? `сильно хочет пить — во рту пересохло` : 'хочется пить' });
    }
    if (c.drunk && now && Number.isFinite(now.min)) {
        const al = (book?.today || []).filter(r => ALC.test(r.what) && !SOFT.test(r.what)).map(r => minAgo(now, r)).filter(m => m !== null && m >= 0 && m <= 300);
        // каждый бокал выветривается за полтора часа
        const level = al.reduce((s, m) => s + Math.max(0, 1 - m / 90 / Math.max(1, al.length)), 0);
        if (level >= 3) out.push({ k: 'drunk', w: 3, t: `${g('пьян', 'пьяна')} — язык заплетается, движения неточные, смелее обычного` });
        else if (level >= 1.6) out.push({ k: 'drunk', w: 2, t: 'навеселе — щёки горят, смех легче, тормоза слабее' });
        else if (level >= 0.6) out.push({ k: 'drunk', w: 1, t: 'слегка под хмельком — теплее и расслабленнее' });
    }
    if (c.temp && ft?.line) out.push({ k: 'temp', w: ft.t <= -10 || ft.t >= 33 ? 3 : ft.t <= 2 || ft.t >= 28 ? 2 : 1, t: ft.line });
    return out;
}

const W_OF = (t) => (/зверски|валится|сильно|пьян(?![а-яё]*ее)|ледян|нечем дышать|до костей|изнывает/.test(t) ? 3 : /нездоров|голод|устал|пить|навеселе|мёрзн|холодно|душно|жарко/.test(t) ? 2 : 1);
const K_OF = (t) => (/голод/.test(t) ? 'food' : /устал|валится|клюёт/.test(t) ? 'energy' : /душ|помыть/.test(t) ? 'clean' : /нездоров/.test(t) ? 'health' : t.slice(0, 18));

/**
 * Частота и паузы. items — строки «Внутри» и/или { k, w, t } отсюда. Возвращает, что сказать модели в этом ответе
 * (самое сильное первым, до двух) или [] — пауза. heavy — тяжёлая сцена: молчат все, кроме самых сильных.
 */
export function bodyxPace(who, items, type, heavy = false) {
    const list = items.map(x => (typeof x === 'string' ? { k: K_OF(x), w: W_OF(x), t: x } : x)).filter(x => x?.t);
    if (!list.length) return [];
    if (!on()) return list.map(x => x.t);
    const L = A.chatArr().length;
    const target = type === 'swipe' ? Math.max(0, A.lastAiIndex?.() ?? L - 1) : type === 'regenerate' ? L : L;
    const sent = M().sent;
    const key = A.canonName(who) || who;
    const s = sent[key];
    if (s && s.at > target) delete sent[key];
    const cur = sent[key];
    if (cur && cur.at === target) return cur.t || [];   // своп того же ответа — то же решение
    const gap = FREQ[cfg().freq] || 2;
    const sorted = list.filter(x => !heavy || x.w >= 3).sort((a, b) => b.w - a.w);
    const since = cur ? target - cur.at : Infinity;
    const pick = sorted.filter(x => {
        const need = Math.max(1, x.w >= 3 ? gap - 1 : x.w <= 1 ? gap * 2 : gap);
        if (since < need) return false;
        // одно и то же подряд — нет, если не стало сильнее
        if (cur?.keys?.includes(x.k) && since <= need && !(cur.w?.[x.k] < x.w)) return false;
        return true;
    }).slice(0, cfg().freq === 'often' ? 3 : 2);
    if (!pick.length) return [];
    sent[key] = { at: target, keys: pick.map(x => x.k), w: Object.fromEntries(pick.map(x => [x.k, x.w])), t: pick.map(x => x.t) };
    return pick.map(x => x.t);
}

export function bodyxCfgHtml(s, sw) {
    const c = cfg();
    return `${sw('on', '🫀 Живые детали тела — частота и паузы: самое сильное первым, одно и то же не подряд, в тяжёлой сцене — только сильное', c, 'bodyx.on')}
        <div class="lf-field"><label>Как часто тело напоминает о себе</label><select data-set="bodyx.freq">${[['rare', 'редко — раз в 4 ответа'], ['norm', 'обычно — через ответ'], ['often', 'часто — каждый ответ']].map(([k, t]) => `<option value="${k}" ${c.freq === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        ${sw('thirst', '💧 Жажда: по тому, когда пил(а); в жару — раньше', c, 'bodyx.thirst')}
        ${sw('drunk', '🍷 Хмель: выпитое за последние часы — под хмельком → навеселе → пьян(а), выветривается', c, 'bodyx.drunk')}
        ${sw('temp', '🌡 Холод и жара: на улице — по погоде, в помещении — топят ли, есть ли кондиционер по эпохе; подвал холоднее, кухня жарче', c, 'bodyx.temp')}`;
}
