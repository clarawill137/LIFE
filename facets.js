// Вкусы по граням (0.79). Её слова 28.11: «Вкусы в лайф, например, показывает не все вкусы, насколько я помню.
// Можно переделать из нашей в типо: любит есть/читать/носить; не любит и тд».
// Почему было «не всё»: на человека хранилось не больше 40 вкусов (41-й выталкивал самый старый), сбор с карточки
// брал за раз 15 «любит» и 8 «не любит», а в запросы уходили последние 10 и 6 — одной кучей, без тем.
// Теперь у вкуса есть грань (еда, напитки, книги…), вид — любит / не любит / привычка, ★ — главное и «временное».
// На экране — все вкусы по граням, без обрезки; в запросы — по граням: все ★, грани, о которых сейчас сцена,
// и по паре с остальных. Идея граней — из ST-Facets (Nufahi, MIT), код свой.
// Данные — те же записи вкусов в sim.js (chatMeta.life… prefs[имя] = [{ t, k, f, star, tmp, era, src, hand, mes }]).

export const FACETS = [
    { id: 'food', ic: '🍽', t: 'Еда', verb: 'есть', kw: 'еда|еду|ужин|обед|завтрак|перекус|кухн|ресторан|кафе|закусочн|голод|блюд|пицц|паст|стейк|суп|сладк|десерт|шоколад|торт|пирог|выпечк|бургер|салат|фрукт|ягод|мяс|рыб|сыр|хлеб|слив|яблок|оладь|блин|олив|орех|мороженое|пончик|хот-дог|еда' },
    { id: 'drink', ic: '☕', t: 'Напитки', verb: 'пить', kw: 'кофе|чай|бар|вин|виски|пив|коктейл|сок|водк|бурбон|ром|какао|лимонад|молок|газировк|напит|выпи|эспрессо|латте|капучино' },
    { id: 'cook', ic: '🍳', t: 'Готовка', verb: 'готовить', kw: 'готов|плит|рецепт|выпека|жарит|варит|духовк|сковород|кастрюл' },
    { id: 'wear', ic: '👗', t: 'Одежда и стиль', verb: 'носить', kw: 'одеж|носит|плать|куртк|рубашк|худи|свитер|джинс|туфл|ботин|кроссов|обув|бель|бутик|гардероб|наряд|костюм|украшен|серьг|кепк|шапк|шарф|перчат|кожанк' },
    { id: 'body', ic: '🧴', t: 'Тело, уход, запахи', verb: '', kw: 'душ|ванн|духи|духов|запах|аромат|парфюм|крем|массаж|волос|причёс|маникюр|кожа|бритв|одеколон|мыло|шампун' },
    { id: 'music', ic: '🎵', t: 'Музыка', verb: 'слушать', kw: 'музык|песн|радио|пластинк|концерт|танц|джаз|рок|свинг|альбом|наушник|поёт|петь|гитар|пианин|оркестр|миллер|синатр' },
    { id: 'read', ic: '📚', t: 'Книги, кино, игры', verb: 'читать и смотреть', kw: 'книг|чита|прочит|роман|стих|фильм|кино|сериал|мульт|видеоигр|телевиз|комикс|журнал|газет|приставк' },
    { id: 'hobby', ic: '🎨', t: 'Хобби', verb: 'делать', kw: 'хобби|рисова|спорт|трениров|бег|бокс|спортзал|мастерск|чинит|конструир|фотограф|рыбалк|шахмат|йог|бейсбол|футбол|стрельб' },
    { id: 'places', ic: '📍', t: 'Места', verb: 'бывать', kw: 'парк|музей|гуля|прогулк|крыш|пляж|бруклин|манхэттен|набережн|город|лес|озер|мост|остров|площад' },
    { id: 'gifts', ic: '🎁', t: 'Подарки и цветы', verb: 'получать', kw: 'подар|сюрприз|день рожден|годовщин|цветы|цветов|пион|роз|тюльпан|букет|ромашк|лили' },
    { id: 'animals', ic: '🐾', t: 'Животные', verb: '', kw: 'кот|кошк|собак|пёс|щен|котён|птиц|лошад|альпин|питом' },
    { id: 'road', ic: '🏍', t: 'Машины и дорога', verb: 'водить', kw: 'машин|мотоцикл|байк|дорог|ехать|езд|водит|руль|гараж|трасс|скорост|харлей' },
    { id: 'work', ic: '🧪', t: 'Работа и деньги', verb: '', kw: 'работ|офис|лаборатор|миссия|задани|деньг|покупк|трат|бизнес|наук|опыт|чертеж|изобрет' },
    { id: 'people', ic: '👥', t: 'Люди и компания', verb: '', kw: 'друз|вечеринк|гост|компани|толп|одиноч|тишин|разговор|сосед|семь' },
    { id: 'routine', ic: '⏰', t: 'Распорядок', verb: '', kw: 'утро|утром|вечер|ночь|ночью|сон|спать|спит|сплю|спят|просып|будильник|ложит|режим|пробежк' },
    { id: 'home', ic: '🏠', t: 'Быт', verb: '', kw: 'уборк|посуд|стирк|квартир|порядок|бардак|мусор|ремонт|диван|кроват|плед' },
    { id: 'weak', ic: '🍫', t: 'Слабости', verb: '', kw: 'слабост|искушен|не может устоять|тайно любит|грешок|обожает сладк' },
    { id: 'comfort', ic: '🫂', t: 'Утешение', verb: '', kw: 'плач|плак|груст|тревог|страх|кошмар|плохо|обним|утеш|успокаива|паник|приступ|держать за руку' },
    { id: 'annoy', ic: '💢', t: 'Что бесит', verb: '', kw: 'бесит|злит|раздраж|ненавид|ссор|терпеть не|выводит' },
    { id: 'holidays', ic: '🎄', t: 'Праздники', verb: 'праздновать', kw: 'праздник|рождеств|новый год|хэллоуин|благодарени|пасх|день независим' },
    { id: 'speech', ic: '💬', t: 'Речь и манеры', verb: '', kw: 'говор|словечк|шутк|ругат|мат |прозвищ|обращен|акцент|кличк' },
];
export const OTHER = { id: 'other', ic: '✳️', t: 'Без грани', verb: '', kw: '' };
const ALL = [...FACETS, OTHER];
// с начала слова: иначе «громкие» — это «ром», а «прогулка» — «гул»
const W = (kw) => `(?:^|[^а-яёa-z])(?:${kw})`;
const RE = Object.fromEntries(FACETS.map(f => [f.id, new RegExp(W(f.kw), 'i')]));
export const facetById = (id) => ALL.find(f => f.id === id) || OTHER;
export const FACET_IDS = FACETS.map(f => f.id);
/** Регэксп для выборки записей лорбука про вкусы (вместо старого короткого). */
export const FACET_LORE_RE = new RegExp(`любит|обожа|нравит|предпочит|не любит|ненавид|терпеть не|не выносит|привычк|вкус|любим|likes?|loves?|hates?|favou?rite|prefer|taste|habit|${FACETS.map(f => f.kw).join('|')}`, 'i');

/** Грань по словам: «кофе с корицей» → drink. Не понять — other. */
export function guessFacet(text) {
    const s = ` ${String(text || '').toLowerCase().replace(/ё/g, 'е')} `;
    let best = 'other', at = Infinity;
    for (const f of FACETS) {
        const m = RE[f.id].exec(s);
        if (m && m.index < at) { at = m.index; best = f.id; }
    }
    return best;
}
export const kindOf = (x) => (x?.k === 'dislike' ? 'dislike' : x?.k === 'habit' ? 'habit' : 'like');
export const facetOf = (x) => (x?.f && FACET_IDS.includes(x.f) ? x.f : guessFacet(x?.t));

/** Грани, о которых сейчас сцена: по словам последних постов и месту. */
export function sceneFacets(text) {
    const s = String(text || '').toLowerCase().replace(/ё/g, 'е');
    const hits = [];
    for (const f of FACETS) {
        const re = new RegExp(W(f.kw), 'gi');
        const n = (s.match(re) || []).length;
        if (n) hits.push([f.id, n]);
    }
    return hits.sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]);
}

const VERB_LINE = (f, k) => {
    if (k === 'habit') return 'привычки';
    const v = facetById(f).verb;
    return `${k === 'dislike' ? 'не любит' : 'любит'}${v ? ` ${v}` : ''}`;
};

/** Строка для запросов: «Баки — еда: любит есть стейк, сливы; не любит оливки. Музыка: …». */
export function prefsLineFor(name, arr, ctxText = '', opt = {}) {
    const list = (Array.isArray(arr) ? arr : []).filter(x => x && x.t && !x.off);
    if (!list.length) return '';
    const hot = new Set(sceneFacets(ctxText));
    const perHot = opt.perHot || 8, perCold = opt.perCold || 2, cap = opt.cap || 26;
    const by = new Map();
    for (const x of list) {
        const f = facetOf(x);
        if (!by.has(f)) by.set(f, []);
        by.get(f).push(x);
    }
    const order = [...by.keys()].sort((a, b) => (hot.has(b) - hot.has(a)) || (by.get(b).some(x => x.star) - by.get(a).some(x => x.star)) || by.get(b).length - by.get(a).length);
    let used = 0;
    const parts = [];
    for (const f of order) {
        const items = by.get(f);
        const lim = hot.has(f) ? perHot : perCold;
        // ★ — всегда, потом свежие
        const pick = [...items.filter(x => x.star), ...items.filter(x => !x.star).reverse()].filter((x, k, a) => a.indexOf(x) === k);
        const take = [];
        for (const x of pick) {
            if (take.length >= lim && !x.star) break;
            if (used >= cap && !x.star) break;
            take.push(x);
            used++;
        }
        if (!take.length) continue;
        const kinds = ['like', 'dislike', 'habit'].map(k => {
            const t = take.filter(x => kindOf(x) === k).map(x => `${x.t}${x.tmp ? ' (сейчас)' : ''}`);
            return t.length ? `${VERB_LINE(f, k)}: ${t.join(', ')}` : '';
        }).filter(Boolean);
        if (kinds.length) parts.push(`${facetById(f).t.toLowerCase()} — ${kinds.join('; ')}`);
        if (used >= cap) break;
    }
    if (!parts.length) return '';
    return `${name}: ${parts.join('. ')}`;
}

// ───────────── экран ─────────────

/** Доска вкусов человека: грани плитками, в каждой три полки. */
export function boardHtml(who, arr, A, opt = {}) {
    const esc = (v) => A.esc(v);
    const list = Array.isArray(arr) ? arr : [];
    const by = new Map(ALL.map(f => [f.id, []]));
    list.forEach((x, n) => by.get(facetOf(x))?.push({ x, n }));
    const shown = ALL.filter(f => by.get(f.id).length || (opt.all && f.id !== 'other'));
    const chip = ({ x, n }) => `<button class="lf-pref${kindOf(x) === 'dislike' ? ' no' : kindOf(x) === 'habit' ? ' habit' : ''}${x.star ? ' star' : ''}${x.tmp ? ' tmp' : ''}" data-act="sim-pref-edit" data-name="${esc(who)}" data-n="${n}" title="${esc(x.src === 'card' ? 'из карточки' : x.src === 'claude' ? 'посев' : x.hand ? 'руками' : Number.isFinite(x.mes) ? `из поста #${x.mes}` : '')}">${x.star ? '★ ' : ''}${esc(x.t)}${x.era ? ` <small>${esc(x.era)}</small>` : ''}</button>`;
    const shelf = (f, k, items) => (items.length ? `<div class="lf-fc-shelf ${k}"><small>${esc(VERB_LINE(f, k))}</small><div class="lf-fc-chips">${items.map(chip).join('')}</div></div>` : '');
    const tiles = shown.map(f => {
        const items = by.get(f.id);
        const k3 = ['like', 'dislike', 'habit'].map(k => shelf(f.id, k, items.filter(r => kindOf(r.x) === k))).join('');
        return `<section class="lf-fc${items.length ? '' : ' empty'}"><header><span>${f.ic}</span><b>${esc(f.t)}</b><small>${items.length || ''}</small>
            <button class="lf-iconbtn sm" data-act="sim-pref-add" data-name="${esc(who)}" data-f="${f.id}" title="добавить">+</button></header>${k3 || '<p class="lf-dim">пусто</p>'}</section>`;
    }).join('');
    const unsorted = by.get('other').length;
    return `<div class="lf-fcs">${tiles || '<div class="lf-empty small">Пока ничего — Летописец запишет, как только это прозвучит в истории, или собери из карточки.</div>'}</div>
    <div class="lf-actions tight">
        <button class="lf-btn ghost" data-act="sim-pref-card" data-name="${esc(who)}">✨ Собрать по граням</button>
        ${unsorted ? `<button class="lf-btn ghost" data-act="sim-pref-sort" data-name="${esc(who)}">🗂 Разложить «без грани» (${unsorted})</button>` : ''}
        <button class="lf-btn ghost" data-act="sim-pref-all" data-name="${esc(who)}">${opt.all ? 'Только заполненные' : 'Все грани'}</button>
    </div>`;
}

/** Лист правки одного вкуса. */
export function editHtml(who, n, x, A) {
    const esc = (v) => A.esc(v);
    const k = kindOf(x);
    const f = facetOf(x);
    const seg = (name, cur, opts) => `<div class="lf-seg" data-seg="${name}">${opts.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" data-act="sim-pref-seg" data-seg="${name}" data-v="${v}">${l}</button>`).join('')}</div>`;
    return `<div class="lf-field"><label>Что</label><input type="text" data-in="ptext" value="${esc(x?.t || '')}"></div>
        <div class="lf-field"><label>Вид</label>${seg('k', k, [['like', '♥ любит'], ['dislike', '✕ не любит'], ['habit', '↻ привычка']])}</div>
        <div class="lf-field"><label>Грань</label><select data-in="pfacet">${ALL.map(o => `<option value="${o.id}"${o.id === f ? ' selected' : ''}>${o.ic} ${esc(o.t)}</option>`).join('')}</select></div>
        <div class="lf-field"><label>Метки</label><div class="lf-chips">
            <button class="lf-chip${x?.star ? ' on' : ''}" data-act="sim-pref-flag" data-k="star">★ главное</button>
            <button class="lf-chip${x?.tmp ? ' on' : ''}" data-act="sim-pref-flag" data-k="tmp">временное</button>
        </div></div>
        <div class="lf-field"><label>Эпоха <small>пусто — всегда</small></label><input type="text" data-in="pera" placeholder="1943, 2024…" value="${esc(x?.era || '')}"></div>
        <div class="lf-actions"><button class="lf-btn primary" data-act="sim-pref-upd" data-name="${esc(who)}" data-n="${Number.isFinite(n) ? n : -1}">Сохранить</button>
        ${Number.isFinite(n) && n >= 0 ? `<button class="lf-btn" data-act="sim-pref-rm" data-name="${esc(who)}" data-n="${n}">Убрать</button>` : ''}</div>`;
}

/** Черновик сбора / раскладки: что предлагает модель, галочки — что взять. */
export function draftHtml(who, draft, A) {
    const esc = (v) => A.esc(v);
    if (!draft?.items?.length) return '<div class="lf-empty small">Модель ничего нового не предложила.</div>';
    const by = new Map(ALL.map(f => [f.id, []]));
    draft.items.forEach((x, n) => by.get(FACET_IDS.includes(x.f) ? x.f : 'other').push({ x, n }));
    const groups = ALL.filter(f => by.get(f.id).length).map(f => `<section class="lf-fc"><header><span>${f.ic}</span><b>${esc(f.t)}</b></header><div class="lf-fc-chips">${by.get(f.id).map(({ x, n }) =>
        `<button class="lf-pref${x.k === 'dislike' ? ' no' : x.k === 'habit' ? ' habit' : ''}${x.on !== false ? ' on' : ' offd'}" data-act="sim-pref-pick" data-n="${n}">${x.on !== false ? '✓ ' : ''}${esc(VERB_LINE(f.id, x.k))}: ${esc(x.t)}${x.era ? ` <small>${esc(x.era)}</small>` : ''}</button>`).join('')}</div></section>`).join('');
    return `<div class="lf-hint">${draft.mode === 'sort' ? 'Так модель разложила то, что было без грани. Сними галочку, если не согласна, — эти останутся как были.' : 'Это модель нашла в карточке и лорбуках. Отмеченное (✓) сохранится, сними галочку с лишнего.'}</div>
        <div class="lf-fcs">${groups}</div>
        <div class="lf-actions"><button class="lf-btn primary" data-act="sim-pref-take" data-name="${esc(who)}">Сохранить отмеченное</button></div>`;
}

// ───────────── модель ─────────────

const FACET_LIST = FACETS.map(f => `${f.id} — ${f.t.toLowerCase()}`).join('; ');

export const COLLECT_SYSTEM = (craft = '') => `Ты ведёшь вкусы персонажа ролевой истории по граням — для подарков, заботы и живых мелочей. Даны карточка персонажа, записи лорбука о нём и то, что уже записано.
Выпиши его ПОСТОЯННЫЕ вкусы по граням: ${FACET_LIST}.
На каждую грань три полки: like — что любит, dislike — что не любит или не выносит, habit — как именно он это делает (привычки и ритуалы: «кофе чёрный, из одной и той же кружки», «спит у двери»).
Только то, что правда есть в тексте или прямо из него следует, без догадок. Не жанром («музыка», «книги»), а предметом, как в тексте: что именно, какое, откуда («свинг — Гленн Миллер», «сливы с рынка»). ${craft}
НЕ вкусы: что тянет или тошнит сейчас (беременность, болезнь), лекарства, симптомы, настроение момента. Уже записанное не повторяй.
Если в тексте вкусы разных эпох (1940-е и наше время), у такого пункта поставь "era": "1940-е" или "сейчас".
Ответь только JSON: {"facets": {"food": {"like": ["1–7 слов"], "dislike": [], "habit": []}, ...}}; пункт можно и объектом {"t": "…", "era": "…"}. До 8 на полку; пустые грани не пиши.`;

export const SORT_SYSTEM = `Разложи вкусы персонажа по граням: ${FACET_LIST}; other — если правда никуда. И уточни вид: like (любит), dislike (не любит), habit (привычка — как именно делает).
Дан нумерованный список «вид: что». Ответь только JSON: {"items": [{"n": 1, "f": "food", "k": "like"}]} — по одному на каждый номер.`;

/** Ответ сбора → [{ t, k, f, era }] без уже записанного. */
export function parseCollect(j, have = [], norm = (s) => String(s).toLowerCase().trim()) {
    const known = new Set(have.map(x => norm(x.t)));
    const out = [];
    const fx = j?.facets && typeof j.facets === 'object' ? j.facets : {};
    for (const [f, shelves] of Object.entries(fx)) {
        const fid = FACET_IDS.includes(f) ? f : 'other';
        for (const k of ['like', 'dislike', 'habit']) {
            for (const it of Array.isArray(shelves?.[k]) ? shelves[k].slice(0, 10) : []) {
                const t = String(typeof it === 'object' ? it?.t || it?.text || '' : it || '').replace(/\s+/g, ' ').trim().slice(0, 80);
                const era = typeof it === 'object' ? String(it?.era || '').trim().slice(0, 20) : '';
                if (t.length < 2 || known.has(norm(t))) continue;
                known.add(norm(t));
                out.push({ t, k, f: fid, era, on: true });
            }
        }
    }
    return out;
}

/** Ответ раскладки → [{ n, f, k }] (n — номер в списке, с 1). */
export function parseSort(j, count) {
    const out = [];
    for (const x of Array.isArray(j?.items) ? j.items : []) {
        const n = Number(x?.n);
        if (!Number.isInteger(n) || n < 1 || n > count) continue;
        const f = FACET_IDS.includes(String(x?.f)) ? String(x.f) : 'other';
        const k = ['like', 'dislike', 'habit'].includes(String(x?.k)) ? String(x.k) : '';
        out.push({ n, f, k });
    }
    return out;
}
