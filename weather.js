// Живая погода за чатом: снег, метель, дождь, гроза, туман — по погоде Horae; свет по времени суток
// (рассвет тёплый, вечер янтарный, ночь синяя). В помещении — «за окном»: реже и тише.
// 0.88 (идеи LumiWeather, код свой): град, пепел, искры, марево; по сезону на природе — листопад, лепестки,
// светлячки летней ночью; в помещении в дождь — капли и запотевание по краю экрана, в снег — иней по углам;
// луна — фаза по дате истории (считается кодом): ночью на небе, в шапке сцены, модели и в кадрах.
// Только CSS-частицы, без картинок и холстов (Safari на айфоне); вкладка в фоне — анимация на паузе.

let A = null;
export function initWeather(api) { A = api; document.addEventListener('visibilitychange', () => host()?.classList.toggle('paused', document.hidden)); }

function cfg() {
    const s = A.settings();
    if (!s.wx || typeof s.wx !== 'object') s.wx = {};
    if (!['live', 'calm', 'off'].includes(s.wx.level)) s.wx.level = 'live';
    if (s.wx.moon === undefined) s.wx.moon = true;
    return s.wx;
}
export const wxLevel = () => cfg().level;
export function setWxLevel(v) { cfg().level = ['live', 'calm', 'off'].includes(v) ? v : 'live'; A.saveSettings(); updateWeather(true); }
export function cycleWx() { setWxLevel({ live: 'calm', calm: 'off', off: 'live' }[cfg().level]); return cfg().level; }

export const OUTSIDE = /лес|парк|сад(?![а-яёa-z0-9])|поле|луг|пляж|берег|улиц|двор|крыш|балкон|мост|набережн|площад|трасс|дорог|озер|река|кладбищ|стоянк|парковк|причал|пирс/i;
export const INDOOR = /квартир|дом(?![а-яёa-z0-9])|дома(?![а-яёa-z0-9])|комнат|кухн|спальн|гостин|ванн|душев|офис|кабинет|лаборат|(?<![а-яёa-z0-9])баз[аеуы](?![а-яёa-z0-9])|штаб|бар(?![а-яёa-z0-9])|кафе|ресторан|отел|номер|машин|салон|самол[её]т|джет|госпитал|больниц|палат|подвал|бункер|склад|ангар|лифт|коридор|магазин|церк|зал(?![а-яёa-z0-9])|клуб|квинджет|кабин/i;

/** Погода из текста Horae: snow | blizzard | rain | storm | fog | hail | ash | embers | haze | '' */
export function wxKind(atm) {
    const t = String(atm || '').toLowerCase();
    if (/метел|вьюг|буран/.test(t)) return 'blizzard';
    if (/град(?![а-яё])|градин|градом/.test(t) && !/градус/.test(t)) return 'hail';
    if (/гроз|молни|гром/.test(t)) return 'storm';
    if (/снег|снеж|снегопад/.test(t) && !/без снега|снег не/.test(t)) return 'snow';
    if (/дожд|ливн|ливень|морос/.test(t) && !/без дождя/.test(t)) return 'rain';
    if (/туман|дымк|смог|мгла/.test(t)) return 'fog';
    if (/пепел|пепл/.test(t)) return 'ash';
    if (/пожар|искр|гар[ьи](?![а-яё])|горит|пылает|пламя|тлеющ/.test(t)) return 'embers';
    if (/жар[аеуы]?(?![а-яё])|зной|пекло|марев|духот|раскал[её]н/.test(t)) return 'haze';
    return '';
}

// ───────────── 0.88: луна и сезонное ─────────────

const SYN = 29.530588853;   // синодический месяц, сутки
const MOON = [
    ['новолуние', '🌑', 'new moon, no moonlight, dark night', 'луны нет — ночь тёмная: без фонарей почти ничего не видно'],
    ['растущий серп', '🌒', 'thin waxing crescent moon, dark night', 'тонкий серп — темно, видно только вблизи'],
    ['первая четверть', '🌓', 'first quarter half moon, dim moonlight', 'половина луны — полутьма'],
    ['растущая луна', '🌔', 'waxing gibbous moon, bright moonlight', 'луна почти полная — светло'],
    ['полнолуние', '🌕', 'full moon, bright silver moonlight, sharp shadows', 'полнолуние — ночь светлая, тени резкие, видно далеко'],
    ['убывающая луна', '🌖', 'waning gibbous moon, bright moonlight', 'луна ещё почти полная — светло'],
    ['последняя четверть', '🌗', 'last quarter half moon, dim moonlight', 'половина луны — полутьма'],
    ['убывающий серп', '🌘', 'thin waning crescent moon, dark night', 'тонкий серп — темно, видно только вблизи'],
];
/** Фаза луны на дату (Date): { age (сутки от новолуния), f (освещённость 0–1), k (0–7), name, glyph, en, hint, wax }. */
export function moonPhase(d) {
    if (!(d instanceof Date) || isNaN(d)) return null;
    const jd = d.getTime() / 86400000 + 2440587.5;
    const age = (((jd - 2451550.1) % SYN) + SYN) % SYN;
    const k = Math.floor((age / SYN) * 8 + 0.5) % 8;
    const [name, glyph, en, hint] = MOON[k];
    return { age, f: (1 - Math.cos((2 * Math.PI * age) / SYN)) / 2, k, name, glyph, en, hint, wax: age < SYN / 2 };
}
const OVERCAST = new Set(['snow', 'blizzard', 'rain', 'storm', 'fog', 'hail', 'ash']);
const NATURE = /лес|парк|сад(?![а-яёa-z0-9])|поле|луг|берег|озер|река|двор|кладбищ|дач|ферм|роща|сквер|алле|загород|за город|деревн|холм|горы|тропа/i;
/** Сезонное на природе: листопад осенью днём, лепестки весной, светлячки летней ночью. */
export function wxExtra(month, tint, natureOut, kind) {
    if (!natureOut || kind || month == null) return '';
    const night = tint === 'night' || tint === 'dusk';
    if (month >= 5 && month <= 7 && night) return 'fireflies';
    if (night) return '';
    if (month >= 8 && month <= 10) return 'leaves';
    if (month >= 3 && month <= 4) return 'petals';
    return '';
}
function storyDate(st) {
    try {
        const d = A.parseDate?.(st?.timestamp?.story_date);
        if (!d || isNaN(d)) return null;
        const h = hourOf(st?.timestamp?.story_time);
        return h == null ? d : new Date(d.getTime() + h * 3600e3);
    } catch { return null; }
}
/** Луна сейчас: { …moonPhase, night, seen } — seen: ночь и небо не затянуто. */
export function moonNow(st = A?.worldState?.()) {
    const p = moonPhase(storyDate(st));
    if (!p) return null;
    const tint = tintOf(st?.timestamp?.story_time, monthOf(st));
    const night = tint === 'night' || tint === 'dusk';
    return { ...p, night, seen: night && !OVERCAST.has(wxKind(st?.scene?.atmosphere)) };
}
/** Для кадров: по-английски, только ночью. */
export function moonEn(date, time, atm) {
    try {
        const p = moonNow({ timestamp: { story_date: date, story_time: time }, scene: { atmosphere: atm } });
        return p?.seen ? p.en : '';
    } catch { return ''; }
}
/** Заметка модели: ночью — какая луна и сколько света. */
export function moonPrompt(type) {
    try {
        if (!A?.hasChat?.() || A.settings().enabled === false || cfg().moon === false || ['quiet', 'impersonate'].includes(type)) return '';
        const p = moonNow();
        return p?.seen ? `[Луна (Life считает по дате истории): ${p.name} — ${p.hint}. Свет и тени ночью — по ней; называть фазу не обязательно.]` : '';
    } catch { return ''; }
}
/** Для шапки сцены: значок луны ночью. */
export function moonGlyph() { try { const p = cfg().moon === false ? null : moonNow(); return p?.seen ? p.glyph : ''; } catch { return ''; } }

function hourOf(time) { const m = String(time || '').match(/(\d{1,2})[:.](\d{2})/); return m ? Number(m[1]) : null; }
function minOf(time) { const m = String(time || '').match(/(\d{1,2})[:.](\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; }
// 1.6: свет по сезону — восход и закат по месяцу (широта Нью-Йорка, местное время с летним), зимой темнеет рано.
// Идея — фаза суток «с поправкой на месяц» TavernOS HUD (alewwi), см. NOTICE-HUD.md.
export const SUN = [[440, 1010], [415, 1045], [430, 1140], [390, 1175], [345, 1205], [325, 1230], [335, 1225], [365, 1195], [395, 1145], [425, 1095], [400, 1005], [430, 990]];
export function sunOf(month) { return Number.isInteger(month) && month >= 0 && month < 12 ? SUN[month] : null; }
function tintOf(time, month = null) {
    const h = hourOf(time);
    if (h == null) return '';
    const sun = sunOf(month);
    if (!sun) {
        if (h >= 22 || h < 5) return 'night';
        if (h < 8) return 'dawn';
        if (h < 17) return '';
        if (h < 20) return 'evening';
        return 'dusk';
    }
    const t = minOf(time) ?? h * 60;
    const [rise, set] = sun;
    if (t < rise - 60 || t >= set + 75) return 'night';
    if (t < rise + 60) return 'dawn';
    if (t < set - 90) return '';
    if (t < set + 20) return 'evening';
    return 'dusk';
}
const monthOf = (st) => { const d = storyDate(st); return d ? d.getMonth() : null; };
const hm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
/** Заметка модели: в сумерки по сезону — уже темно или ещё светло (зимой в 17:00 темно, летом в 20:00 светло). */
export function lightPrompt(type) {
    try {
        if (!A?.hasChat?.() || A.settings().enabled === false || cfg().season === false || ['quiet', 'impersonate'].includes(type)) return '';
        const st = A.worldState();
        const sun = sunOf(monthOf(st));
        const t = minOf(st?.timestamp?.story_time);
        if (!sun || t == null) return '';
        const [rise, set] = sun;
        if (Math.abs(t - set) <= 150) return `[Свет по сезону: закат около ${hm(set)} — ${t < set - 20 ? 'ещё светло' : t <= set + 20 ? 'солнце садится' : t <= set + 60 ? 'сумерки' : 'уже темно, горят фонари и окна'}.]`;
        if (Math.abs(t - rise) <= 120) return `[Свет по сезону: рассвет около ${hm(rise)} — ${t < rise - 30 ? 'ещё темно' : t <= rise + 20 ? 'светает' : 'уже светло'}.]`;
        return '';
    } catch { return ''; }
}

function host() { return document.getElementById('lf-wx'); }
function ensureHost() {
    let el = host();
    if (el) return el;
    el = document.createElement('div');
    el.id = 'lf-wx';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<i class="lf-wx-tint"></i><div class="lf-wx-fx"></div>';
    const bg = document.getElementById('lf-bg') || document.getElementById('bg1');
    if (bg?.parentNode) bg.parentNode.insertBefore(el, bg.nextSibling); else document.body.prepend(el);
    if (document.hidden) el.classList.add('paused');
    return el;
}

const rnd = (a, b) => a + Math.random() * (b - a);

function particles(kind, inside, level) {
    const k = level === 'calm' ? 0.5 : 1;
    const n = Math.round(({ snow: 26, blizzard: 46, rain: 36, storm: 40, hail: 30, ash: 22, embers: 18 }[kind] || 0) * (inside ? 0.5 : 1) * k);
    const out = [];
    for (let i = 0; i < n; i++) {
        if (kind === 'hail') {
            out.push(`<i class="g" style="--x:${rnd(-5, 102).toFixed(1)}%;--s:${rnd(2.5, 4.5).toFixed(1)}px;--o:${rnd(0.45, 0.85).toFixed(2)};--d:${rnd(0.45, 0.8).toFixed(2)}s;--del:-${rnd(0, 1.6).toFixed(2)}s"></i>`);
        } else if (kind === 'ash') {
            out.push(`<i class="ash" style="--x:${rnd(-5, 100).toFixed(1)}%;--s:${rnd(2, 4).toFixed(1)}px;--o:${rnd(0.3, 0.7).toFixed(2)};--d:${rnd(9, 18).toFixed(1)}s;--del:-${rnd(0, 18).toFixed(1)}s;--dx:${rnd(-40, 40).toFixed(0)}px"></i>`);
        } else if (kind === 'embers') {
            out.push(`<i class="em" style="--x:${rnd(0, 100).toFixed(1)}%;--s:${rnd(2, 3.6).toFixed(1)}px;--o:${rnd(0.5, 0.95).toFixed(2)};--d:${rnd(4, 8).toFixed(1)}s;--del:-${rnd(0, 8).toFixed(1)}s;--dx:${rnd(-50, 50).toFixed(0)}px"></i>`);
        } else if (kind === 'snow' || kind === 'blizzard') {
            const big = kind === 'blizzard';
            out.push(`<i class="f" style="--x:${rnd(-5, 100).toFixed(1)}%;--s:${rnd(2, big ? 4.5 : 5.5).toFixed(1)}px;--o:${rnd(0.35, 0.9).toFixed(2)};--d:${rnd(big ? 3.5 : 8, big ? 7 : 16).toFixed(1)}s;--del:-${rnd(0, 16).toFixed(1)}s;--dx:${rnd(big ? 60 : -40, big ? 180 : 40).toFixed(0)}px"></i>`);
        } else {
            out.push(`<i class="r" style="--x:${rnd(-10, 105).toFixed(1)}%;--h:${rnd(14, 26).toFixed(0)}px;--o:${rnd(0.18, 0.45).toFixed(2)};--d:${rnd(0.55, 1.05).toFixed(2)}s;--del:-${rnd(0, 2).toFixed(2)}s"></i>`);
        }
    }
    if (kind === 'fog') out.push('<i class="fog a"></i><i class="fog b"></i>');
    if (kind === 'storm') out.push('<i class="flash"></i>');
    if (kind === 'haze') out.push('<i class="haze"></i>');
    return out.join('');
}

/** 0.88: сезонное — немного, медленно. */
function extraFx(x, level) {
    const n = Math.round(({ leaves: 10, petals: 12, fireflies: 12 }[x] || 0) * (level === 'calm' ? 0.5 : 1));
    const out = [];
    const tones = { leaves: ['#c8742c', '#b5523b', '#d9a441', '#8f5a2a'], petals: ['#f4c6d4', '#f8dbe3', '#eab0c4'], fireflies: ['#e8f59a'] }[x] || ['#fff'];
    for (let i = 0; i < n; i++) {
        const c = tones[i % tones.length];
        if (x === 'fireflies') out.push(`<i class="ff" style="--x:${rnd(2, 98).toFixed(1)}%;--y:${rnd(35, 92).toFixed(1)}%;--d:${rnd(5, 11).toFixed(1)}s;--del:-${rnd(0, 11).toFixed(1)}s;--dx:${rnd(-60, 60).toFixed(0)}px;--dy:${rnd(-50, 30).toFixed(0)}px;--c:${c}"></i>`);
        else out.push(`<i class="lv ${x}" style="--x:${rnd(-5, 100).toFixed(1)}%;--s:${rnd(x === 'leaves' ? 7 : 5, x === 'leaves' ? 12 : 8).toFixed(1)}px;--d:${rnd(9, 17).toFixed(1)}s;--del:-${rnd(0, 17).toFixed(1)}s;--dx:${rnd(-90, 90).toFixed(0)}px;--r:${rnd(180, 720).toFixed(0)}deg;--c:${c}"></i>`);
    }
    return out.join('');
}
/** 0.88: стекло — в помещении: капли и запотевание в дождь, иней по углам в снег. */
function glassFx(kind, inside) {
    if (!inside) return '';
    if (['rain', 'storm', 'hail'].includes(kind)) {
        const out = ['<i class="mist"></i>'];
        for (let i = 0; i < 14; i++) {
            const edge = i % 2 ? rnd(0, 14) : rnd(86, 100);
            out.push(`<i class="drop" style="--x:${edge.toFixed(1)}%;--y:${rnd(0, 55).toFixed(1)}%;--s:${rnd(4, 9).toFixed(1)}px;--d:${rnd(6, 14).toFixed(1)}s;--del:-${rnd(0, 14).toFixed(1)}s"></i>`);
        }
        return out.join('');
    }
    if (kind === 'snow' || kind === 'blizzard') return '<i class="frost"></i>';
    return '';
}
/** 0.88: луна на небе — фаза полудиском и эллипсом терминатора (CSS). */
function moonFx(p, inside) {
    if (!p?.seen) return '';
    const lit = p.f > 0.5;
    return `<i class="moon ${p.wax ? 'wax' : 'wane'}${inside ? ' in' : ''}" style="--glow:${(0.15 + p.f * 0.45).toFixed(2)}"><b></b><u style="--tw:${Math.abs(2 * p.f - 1).toFixed(3)};--tc:${lit ? 'var(--lf-moon-lit)' : 'var(--lf-moon-dark)'}"></u></i>`;
}

let last = '';
export function updateWeather(force = false) {
    if (!A?.hasChat?.() || A.settings().enabled === false || cfg().level === 'off') { host()?.remove(); last = ''; return; }
    const st = A.worldState();
    const kind = wxKind(st.scene?.atmosphere);
    const tint = cfg().season === false ? tintOf(st.timestamp?.story_time) : tintOf(st.timestamp?.story_time, monthOf(st));
    const loc = String(st.scene?.location || '');
    const leaf = loc.split(/\s*[·・›>]\s*/).filter(Boolean).slice(-1)[0] || loc;
    const inside = OUTSIDE.test(leaf) ? false : INDOOR.test(loc);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const d = storyDate(st);
    const extra = wxExtra(d ? d.getMonth() : null, tint, !inside && NATURE.test(leaf), kind);
    const moon = cfg().moon === false ? null : moonNow(st);
    const sig = `${kind}|${tint}|${inside}|${cfg().level}|${reduce}|${extra}|${moon?.seen ? moon.k : ''}`;
    if (!force && sig === last && host()) return;
    last = sig;
    if (!kind && !tint && !extra) { host()?.remove(); return; }
    const el = ensureHost();
    el.className = ['wx', kind && `wx-${kind}`, tint && `t-${tint}`, inside && 'inside', extra && `x-${extra}`, document.hidden && 'paused'].filter(Boolean).join(' ');
    const fx = el.querySelector('.lf-wx-fx');
    fx.innerHTML = reduce ? moonFx(moon, inside) : [moonFx(moon, inside), kind ? particles(kind, inside, cfg().level) : '', extra ? extraFx(extra, cfg().level) : '', glassFx(kind, inside)].join('');
}

/** Подпись для пульта: что сейчас за окном. */
export function wxLabel() {
    const lv = cfg().level;
    if (lv === 'off') return 'Погода выкл';
    const k = A?.hasChat?.() ? wxKind(A.worldState().scene?.atmosphere) : '';
    const w = { snow: 'Снег', blizzard: 'Метель', rain: 'Дождь', storm: 'Гроза', fog: 'Туман', hail: 'Град', ash: 'Пепел', embers: 'Искры', haze: 'Марево' }[k] || 'Погода';
    const m = moonGlyph();
    return `${lv === 'calm' ? `${w} · тихо` : w}${m ? ` ${m}` : ''}`;
}
