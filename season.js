// Сезоны и праздники по дате истории + цветокор сцены по настроению.
// Модель получает сезонные мелочи и ближайший праздник (без лекций — штрихами); интерфейс одевается по сезону
// (иней зимой, листья осенью, гирлянда под Рождество, тыквы на Хэллоуин). Цветокор: фон сцены и слой поверх него
// окрашиваются по тону сцены — нежность теплее, тоска холоднее и тише, ссора краснее, опасность — контрастнее.

let A = null;
export function initSeason(api) { A = api; }

const esc = (v) => A.esc(v);
const DAY = 864e5;
const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

function cfg() {
    const s = A.settings();
    if (!s.season || typeof s.season !== 'object') s.season = {};
    const c = s.season;
    if (c.on === undefined) c.on = true;
    if (c.ui === undefined) c.ui = true;
    if (c.grade === undefined) c.grade = true;
    return c;
}

function storyDate() {
    try { const d = A.parseDate(A.worldState().timestamp?.story_date); if (d && !isNaN(d)) { d.setHours(0, 0, 0, 0); return d; } } catch { /* */ }
    return null;
}

const SEASON = (m) => (m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn');
const SEASON_RU = { winter: 'зима', spring: 'весна', summer: 'лето', autumn: 'осень' };
const DETAILS = [
    'холод и слякоть, соль на тротуарах, выброшенные ёлки у бордюров, короткие серые дни',
    'серый мороз, снег вперемешку с дождём, рано темнеет; к середине месяца — сердечки в витринах',
    'первая оттепель, тающий грязный снег, резкий ветер, лужи и первые тёплые дни',
    'цветут вишни и магнолии, переменчивые дожди, куртки нараспашку',
    'всё зелёное, тёплые вечера, столики кафе на тротуарах, запах сирени и асфальта после дождя',
    'начинается жара, длинные светлые вечера, открытые окна, гул кондиционеров',
    'липкая жара и духота, гул кондиционеров, грозы к вечеру, вечера на крышах',
    'влажная жара, город полупустой — все в отпусках, грозы, первые жёлтые листья',
    'мягкое тепло, ещё зелено, но вечера прохладнее; начало учёбы',
    'листья желтеют и падают, тыквы на крыльцах, прохладные вечера, пахнет прелой листвой',
    'голые деревья, холодный дождь, ранние сумерки, к концу месяца — гирлянды и запах корицы',
    'ёлки и гирлянды на улицах, витрины в огнях, каток, ранние сумерки, мороз и пар изо рта',
];

// 1.11: сороковые — без кондиционеров, гирлянд по всей улице и столиков кафе; в войну в Европе — затемнение
const DETAILS40 = [
    'холод и слякоть, печной и угольный дым, короткие серые дни', 'серый мороз, снег вперемешку с дождём, рано темнеет, пахнет углём',
    'первая оттепель, тающий грязный снег, резкий ветер, лужи и первые тёплые дни', 'цветут сады, переменчивые дожди, пальто и шинели нараспашку',
    'всё зелёное, тёплые вечера, запах сирени и мокрой земли', 'начинается жара, длинные светлые вечера, окна настежь',
    'липкая жара и духота, окна настежь, грозы к вечеру, спать невозможно', 'влажная жара, пыль, грозы, первые жёлтые листья',
    'мягкое тепло, ещё зелено, но вечера прохладнее', 'листья желтеют и падают, прохладные вечера, пахнет прелой листвой и дымом',
    'голые деревья, холодный дождь, ранние сумерки, грязь', 'еловые ветки и самодельные игрушки, свечи, ранние сумерки, мороз и пар изо рта',
];
const STATES = /бруклин|нью-?йорк|манхэтт|вашингтон|лихай|сша(?![а-яё])|америк|brooklyn|new york|manhattan|washington|lehigh/i;
const f40 = (y) => y < 1960;
const war = (d) => d >= new Date(1939, 8, 1) && d < new Date(1945, 8, 2);
/** Приметы месяца — по году истории и месту. */
export function seasonDetails(d, loc = '') {
    const m = d.getMonth();
    if (!f40(d.getFullYear())) return DETAILS[m];
    return `${DETAILS40[m]}${war(d) && (m >= 8 || m <= 3) && !STATES.test(loc) ? '; окна затемнены, фонари не горят, в витринах пусто' : ''}`;
}

const detailsNow = (s) => { let loc = ''; try { loc = A.worldState().scene?.location || ''; } catch { /* */ } return seasonDetails(s.d, loc); };

function nthWeekday(y, m, wd, n) { const d = new Date(y, m, 1); const k = (wd - d.getDay() + 7) % 7; return new Date(y, m, 1 + k + (n - 1) * 7); }
function lastWeekday(y, m, wd) { const d = new Date(y, m + 1, 0); const k = (d.getDay() - wd + 7) % 7; return new Date(y, m, d.getDate() - k); }
function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, mo - 1, da);
}

/** Праздники года: [id, название, дата, что модели]. */
export function holidays(y) {
    const w = y >= 1940 && y <= 1945, old = f40(y);   // война: ни фейерверков, ни шоколадных зайцев
    return [
        ['newyear', 'Новый год', new Date(y, 0, 1), w ? 'бой часов по радио, тост вполголоса, и загадывают все одно — чтобы кончилась война' : 'фейерверки, шампанское, обещания на год'],
        ['valentine', 'День святого Валентина', new Date(y, 1, 14), w ? 'открытки и письма — с фронта и на фронт' : old ? 'открытки, цветы, конфеты в коробке' : 'сердечки, цветы, столики в ресторанах забронированы'],
        ['march8', '8 Марта', new Date(y, 2, 8), 'в Америке его почти не празднуют — но для тех, кто из Союза, это свой день'],
        ['patrick', 'День святого Патрика', new Date(y, 2, 17), 'парад на Пятой авеню, всё зелёное, пьяные в барах'],
        ['easter', 'Пасха', easter(y), w ? 'месса, крашеные яйца, если их достали, обед по карточкам' : 'крашеные яйца, шоколадные зайцы, семейные обеды'],
        ['mother', 'День матери', nthWeekday(y, 4, 0, 2), old ? 'цветы и письма мамам' : 'цветы мамам, бранчи'],
        ['memorial', 'День памяти', y < 1971 ? new Date(y, 4, 30) : lastWeekday(y, 4, 1), 'память погибших солдат, флаги, начало лета'],
        ['july4', 'День независимости', new Date(y, 6, 4), w ? 'флаги и оркестр, фейерверков нет — порох нужен фронту; и это день рождения Стива' : 'фейерверки, барбекю, флаги — и это день рождения Стива'],
        ['labor', 'День труда', nthWeekday(y, 8, 1, 1), 'конец лета, последние барбекю'],
        ['halloween', 'Хэллоуин', new Date(y, 9, 31), 'тыквы, костюмы, дети за конфетами'],
        y < 1954
            ? ['veterans', 'День перемирия', new Date(y, 10, 11), 'годовщина конца Первой мировой: минута молчания в одиннадцать утра, маки, ветераны той войны на парадах']
            : ['veterans', 'День ветеранов', new Date(y, 10, 11), 'парады ветеранов, флаги — для солдата Второй мировой это не просто выходной'],
        ['thanks', 'День благодарения', y < 1939 ? lastWeekday(y, 10, 4) : nthWeekday(y, 10, 4, y === 1940 || y === 1941 ? 3 : 4),
            y >= 1942 && y <= 1944 ? 'индейка по карточкам, семья за столом, пустые стулья тех, кто на фронте; парада Macy\'s нет — война' : 'индейка, семья за столом, парад Macy\'s'],
        ['xmas', 'Рождество', new Date(y, 11, 25), w ? 'ёлка с бумажными игрушками, месса, письма от своих, снег' : 'ёлка, подарки, семья, снег'],
        ...ownHolidays(y),
    ];
}

// ───────────── 1.6: праздники мира — фандомные и придуманные (по мотивам HUD) ─────────────
// Вписать руками или «Найти по лорбукам». Они идут туда же, куда обычные: модели (сезон), в Hearthtide (подготовка
// за несколько дней) и через него — в календарь Life.

function ownList() { const c = cfg(); if (!Array.isArray(c.own)) c.own = []; return c.own; }
function ownHolidays(y) {
    if (!A) return [];
    return ownList().filter(h => h && !h.off).map(h => {
        const m = String(h.md || '').match(/^(\d{1,2})[.\-\/](\d{1,2})$/);
        if (!m) return null;
        const [dd, mm] = /^\d{1,2}[.]/.test(h.md) ? [+m[1], +m[2]] : [+m[2], +m[1]];
        if (h.from && y < h.from) return null;
        return [`own-${h.id}`, h.name, new Date(y, mm - 1, dd), h.note || 'праздник этого мира'];
    }).filter(Boolean);
}
function ownHtml() {
    const l = ownList();
    return `${A.sec('Праздники мира', 'фандомные и придуманные')}
    ${l.length ? `<div class="lf-own-hol">${l.map(h => `<div class="lf-own-hol-r${h.off ? ' off' : ''}"><b>${esc(h.md)}</b><span>${esc(h.name)}${h.note ? `<small>${esc(h.note)}</small>` : ''}${h.src ? `<small class="dim">из: ${esc(h.src)}</small>` : ''}</span>
        <button class="lf-link" data-act="sea-own-off" data-id="${esc(h.id)}">${h.off ? 'вкл.' : 'выкл.'}</button><button class="lf-link" data-act="sea-own-del" data-id="${esc(h.id)}">✕</button></div>`).join('')}</div>` : '<div class="lf-hint">День основания Щ.И.Т.а, годовщина Битвы за Нью-Йорк, свой семейный день — модель узнает о нём заранее, Hearthtide подготовит, календарь покажет.</div>'}
    <div class="lf-inline"><input type="text" data-in="sea-own-md" placeholder="ДД.ММ" style="max-width:5.5em"><input type="text" data-in="sea-own-name" placeholder="название"><input type="text" data-in="sea-own-note" placeholder="как отмечают (необязательно)"><button class="lf-btn small" data-act="sea-own-add">${A.icon('plus')}</button></div>
    <div class="lf-actions tight"><button class="lf-btn ghost" data-act="sea-own-find">${A.icon('sparkles')} Найти по лорбукам</button></div>`;
}
async function ownFind() {
    const sys = 'Найди праздники и памятные даты ЭТОГО мира в лорбуках, карточках и каноне фандома: фандомные (дни основания организаций, годовщины битв, дни памяти героев), придуманные в истории (семейные, традиции героев). Обычные государственные (Рождество, Новый год, 4 июля, Хэллоуин) НЕ пиши. Только с известной датой. JSON: {"hol":[{"md":"ДД.ММ","name":"название","note":"как отмечают, 4-12 слов","from":год_с_которого_есть_или_0,"src":"откуда"}]}';
    const ask = A.askFillJson || A.askJson;
    const j = await ask([{ role: 'system', content: sys }, { role: 'user', content: 'Найди праздники мира.' }], 1500, { check: (x) => Array.isArray(x?.hol), what: 'Праздники мира' }, {});
    const l = ownList();
    let n = 0;
    for (const x of (j.hol || []).slice(0, 20)) {
        const md = String(x?.md || '').trim(), name = String(x?.name || '').trim().slice(0, 60);
        if (!/^\d{1,2}\.\d{1,2}$/.test(md) || !name || l.some(h => A.norm(h.name) === A.norm(name))) continue;
        l.push({ id: A.uid(), md, name, note: String(x?.note || '').trim().slice(0, 120), from: Number(x?.from) > 0 ? Math.round(Number(x.from)) : 0, src: String(x?.src || '').trim().slice(0, 60) });
        n++;
    }
    A.saveSettings();
    return n;
}

/** { season, month, near: [праздник, через сколько дней], holidayNow } */
export function seasonNow() {
    const d = storyDate();
    if (!d) return null;
    const list = [...holidays(d.getFullYear()), ...holidays(d.getFullYear() + 1)];
    const near = list.map(([id, name, date, note]) => ({ id, name, note, days: Math.round((date - d) / DAY) })).filter(x => x.days >= 0 && x.days <= 10).sort((a, b) => a.days - b.days);
    const now = near.find(x => x.days === 0) || null;
    const xmasWeek = d.getMonth() === 11 && d.getDate() >= 15;
    const nyWeek = (d.getMonth() === 11 && d.getDate() >= 26) || (d.getMonth() === 0 && d.getDate() <= 2);
    return { d, season: SEASON(d.getMonth()), month: d.getMonth(), near, now, deco: now?.id || (nyWeek ? 'newyear' : xmasWeek ? 'xmas' : near[0]?.days <= 3 ? near[0].id : '') };
}

/** 1.13: один праздник — одна заметка. О каком скажет «Сезон»: о том, которого не ведёт сосед (Hearthtide — там и планы, и подарки). */
function ownDay(s) {
    let told = [];
    try { told = A.daysTold?.() || []; } catch { /* без соседей */ }
    const mine = (h) => !told.some(x => x && (x.id === h.id || A.norm(x.name) === A.norm(h.name)));
    if (s.now && mine(s.now)) return s.now;
    return s.near.find(h => h.days > 0 && mine(h)) || null;
}
/** Чтобы «Календарь» не повторял: [{ id, d: 'ГГГГ-ММ-ДД', name }]. */
export function seasonTold() {
    if (!A?.hasChat?.() || cfg().on === false) return [];
    const s = seasonNow(), h = s && ownDay(s);
    if (!h) return [];
    const d = new Date(s.d.getFullYear(), s.d.getMonth(), s.d.getDate() + h.days);
    return [{ id: h.id, d: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, name: h.name }];
}

export function seasonPrompt(type) {
    if (!A?.hasChat?.() || cfg().on === false || type === 'quiet' || type === 'impersonate') return '';
    const s = seasonNow();
    if (!s) return '';
    const part = s.d.getDate() <= 10 ? 'начало' : s.d.getDate() <= 20 ? 'середина' : 'конец';
    const bits = [`Сезон: ${SEASON_RU[s.season]}, ${part} ${MON[s.month]} — ${detailsNow(s)}.`];
    const h = ownDay(s);
    if (h) bits.push(h.days ? `${h.days === 1 ? 'Завтра' : `Через ${h.days} ${A.plural(h.days, 'день', 'дня', 'дней')}`} — ${h.name} (${h.note}).` : `Сегодня ${h.name}: ${h.note}.`);
    return `[${bits.join(' ')} Пусть время года проступает в мелочах — свет, одежда, улица, разговоры, — без лекций и не в каждой строке.]`;
}

// ───────────── интерфейс по сезону и цветокор ─────────────

const SEASONS = ['winter', 'spring', 'summer', 'autumn'];
const DECOS = ['xmas', 'newyear', 'halloween', 'valentine', 'july4', 'thanks', 'patrick', 'easter'];
const GRADE = {
    tender: 'warm', comfort: 'amber', passion: 'rose', rough: 'crimson', play: 'bright', fun: 'bright',
    tension: 'teal', fight: 'crimson', drama: 'blue', danger: 'contrast',
};

export function applySeason() {
    const b = document.body;
    if (!b) return;
    const c = cfg();
    const on = A?.hasChat?.() && A.settings().enabled !== false;
    const s = on && c.ui ? seasonNow() : null;
    for (const k of SEASONS) b.classList.toggle(`lf-season-${k}`, !!s && s.season === k);
    for (const k of DECOS) b.classList.toggle(`lf-deco-${k}`, !!s && s.deco === k);
    // цветокор по тону сцены
    let g = '';
    if (on && c.grade) {
        try {
            const m = A.moodNow();
            const tone = m.manual || m.auto || '';
            g = m.intimOn ? 'rose' : GRADE[tone] || '';
        } catch { /* */ }
    }
    for (const k of new Set(Object.values(GRADE))) b.classList.toggle(`lf-grade-${k}`, g === k);
    let el = document.getElementById('lf-grade');
    if (!g) { el?.remove(); return; }
    if (!el) {
        el = document.createElement('div');
        el.id = 'lf-grade';
        el.setAttribute('aria-hidden', 'true');
        const bg = document.getElementById('lf-bg') || document.getElementById('bg1');
        if (bg?.parentNode) bg.parentNode.insertBefore(el, bg.nextSibling); else document.body.prepend(el);
    }
    el.className = `g-${g}`;
}

export function seasonHtml() {
    const s = seasonNow();
    const c = cfg();
    const ic = { winter: 'snow', spring: 'tree', summer: 'sun', autumn: 'moon' };
    return `${s ? `<div class="lf-season-card s-${s.season}">${A.icon(ic[s.season])}<span><b>${SEASON_RU[s.season][0].toUpperCase()}${SEASON_RU[s.season].slice(1)}</b><small>${esc(detailsNow(s))}</small>${s.now ? `<em>Сегодня — ${esc(s.now.name)}</em>` : s.near[0] ? `<em>${s.near[0].days === 1 ? 'Завтра' : `Через ${s.near[0].days} дн`} — ${esc(s.near[0].name)}</em>` : ''}</span></div>` : ''}
    <label class="lf-switch"><input type="checkbox" data-act="sea-on" ${c.on !== false ? 'checked' : ''}><span></span>Модель знает время года и праздники</label>
    <label class="lf-switch"><input type="checkbox" data-act="sea-ui" ${c.ui ? 'checked' : ''}><span></span>Интерфейс по сезону (иней, листья, гирлянда)</label>
    <label class="lf-switch"><input type="checkbox" data-act="sea-grade" ${c.grade ? 'checked' : ''}><span></span>Цветокор фона по настроению сцены</label>
    ${ownHtml()}`;
}

export async function seasonClick(act, el) {
    if (!act.startsWith('sea-')) return false;
    const c = cfg();
    if (act.startsWith('sea-own-')) {
        const l = ownList();
        const box = el.closest('.lf-body, .lf-sheet') || document;
        const v = (k) => box.querySelector(`[data-in="sea-own-${k}"]`)?.value?.trim() || '';
        if (act === 'sea-own-add') {
            const md = v('md'), name = v('name');
            if (!/^\d{1,2}\.\d{1,2}$/.test(md) || !name) { A.toast('warning', 'Дата — ДД.ММ и название', '🎉 Праздники мира'); return true; }
            l.push({ id: A.uid(), md, name: name.slice(0, 60), note: v('note').slice(0, 120), from: 0, src: '' });
        }
        if (act === 'sea-own-del') c.own = l.filter(h => h.id !== el.dataset.id);
        if (act === 'sea-own-off') { const h = l.find(x => x.id === el.dataset.id); if (h) h.off = !h.off; }
        if (act === 'sea-own-find') { const n = await A.withBusy(el, () => ownFind(), 'Ищу…'); A.toast(n ? 'success' : 'info', n ? `Нашла праздников: ${n}` : 'Новых не нашлось', '🎉 Праздники мира'); }
        A.saveSettings(); A.updatePrompt(); A.render?.();
        return true;
    }
    if (act === 'sea-on') c.on = !!el.checked;
    if (act === 'sea-ui') c.ui = !!el.checked;
    if (act === 'sea-grade') c.grade = !!el.checked;
    A.saveSettings();
    A.updatePrompt();
    applySeason();
    return true;
}
