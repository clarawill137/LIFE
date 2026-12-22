// Настройки 1.6 — по мотивам настроек TavernOS HUD (alewwi), код свой; см. NOTICE-HUD.md. Её выбор 15.12 — пп. 51–53:
// поиск по настройкам, «?» у каждой строки (пояснение прячется, пока не спросишь), «Что-то не так?» (жалоба →
// ассистент подскажет, какие выключатели поменять, карточками с ↶), уровни Лёгкий / Обычный / Полный (с «вернуть как
// было»), окно «Что нового» после обновления и «Лёгкое чтение» — крупнее, спокойнее, без стекла.

let A = null;
export function initSetui(api) { A = api; applyEasy(); }
const esc = (v) => A.esc(v);

// уровни: что включено. Остальные выключатели групп (HUD_KEYS и пристроек) — выключены (Лёгкий) или как в Обычном
const LIGHT = ['scars', 'know', 'heat', 'diary', 'closed', 'star', 'bodyx', 'inbox', 'trust2'];
const OFF_NORMAL = ['comic', 'credits', 'eyes', 'memes', 'interro', 'tail', 'board', 'peek'];
export const LEVELS = { light: ['🌱', 'Лёгкий', 'только главное: шрамы, кто что знает, близость, дневники, тело, закрытая сцена'], normal: ['🌿', 'Обычный', 'всё, кроме редкого: комикса, титров, допросной, наружки, доски, мемов'], full: ['🌳', 'Полный', 'всё включено'] };

function groups() {
    const s = A.settings();
    return Object.keys(s).filter(k => s[k] && typeof s[k] === 'object' && !Array.isArray(s[k]) && typeof s[k].on === 'boolean' && !['chron', 'detail', 'shot', 'call', 'music', 'aide2', 'born', 'wx', 'season', 'mapx'].includes(k));
}
export function levelOf(k, lv) { return lv === 'full' ? true : lv === 'light' ? LIGHT.includes(k) : !OFF_NORMAL.includes(k); }
function setLevel(lv) {
    const s = A.settings();
    const before = {};
    for (const k of groups()) { before[k] = s[k].on; s[k].on = levelOf(k, lv); }
    s.setui = { ...(s.setui || {}), level: lv, undo: before };
    A.saveSettings(); A.updatePrompt?.();
}

// ───────────── что нового ─────────────

export const NEWS = {
    '1.10.1': [
        '🧵 GPT теперь тоже видит твой пост и прошлые ответы, а не простыню летописи Хорая: подгонка запроса работает и у него (раньше — только у Claude)',
    ],
    '1.10.0': [
        '🫀 Нутро: последним перед ответом (после него — только твоё OOC) модели уходит короткий заказ — половина текста мыслями и чувствами, свой абзац на каждое твоё слово и касание, что у него внутри прямо сейчас, ползунки и манера из Пульта, образец «сухо → как надо». Пульт → 🫀 Нутро',
        '🫀 Под ответом — сколько слов вышло изнутри; сухо — «↻ толще»: тот же ответ новым свайпом, мыслей и чувств больше',
        '🧵 Claude видит твой пост и прошлые ответы, а не простыню летописи Хорая: повторы того, что уже есть в памяти, на время запроса уходят',
        '🧠 Мозг слышно: его чувство и причина — в «Нутре», в «Что вело ответ» его теперь видно; пропущенные ответы Летописец дочитывает сам',
        '🎲 Кубик «реакция» больше не гасит чувство: «тише» — это про голос, внутри — в полный рост. При нежнятинке и огне отмалчиваться не выпадает',
        '🎚 «Темп» не просит 500 знаков на короткий пост — длина как в пресете',
    ],
    '1.9.0': [
        '⚡ Чат открывается и живёт в разы быстрее: Life пересчитывала весь чат на каждый чих — на цвете реплик, шкалах пар и окне «Мозг» страница стояла колом',
        '🧰 «Из Ангара» в Вещах и Гараже: стволы, изобретения, броня, сумки и костюмы, при себе и дома (сделано ещё 15.12, но до сервера не доезжало)',
        '📖 Помощники Life читают пост целиком. Раньше дневник, «Подслушанное», «Глазами Хеди», кадры, комикс, повестки и ещё пара десятков видели первые 700–9000 знаков из твоих 15–30 тысяч',
        '🧭 «Компас» под постом («Драма: …», «Вайлд: …») — это идеи, а не события: Летописец больше не записывает их как случившееся',
        '✨ Контролёр проверяет весь ответ: меньше лишних рероллов «не ответил на главное», правок — до десяти',
        '📦 Пресет на сервере новее включённого — Life скажет и подхватит поменявшиеся блоки одной кнопкой; твои выключатели и правки целы',
        '🪶 Служебные копии у старых постов убирает сама: чат легче примерно на четверть. Тексты, варианты и мысли — на месте. Выключатель — Мир → ⚙ → «Разгрузка чата»',
        '📏 «Подробно», «Максимум», Пульт и «⤓ Продолжить» берут норму длины из пресета (сейчас 2000–3500 слов)',
        '💾 После поста чат сохраняется реже: открытие чата больше не гоняет его на сервер просто так',
        '🧭 Ушла в другой чат, пока модель думала, — её ответ туда больше не ложится (итог дня 2024-го мог оказаться в сороковых)',
    ],
    '1.8.0': [
        '⤓ «Продолжить» под последним ответом: ещё минимум столько же — сперва то, на что он не ответил (по твоему ходу до последней строки), потом дальше. Текст идёт живьём, «⏹ хватит» — оставить, что есть',
        '↻ «Другое» — другое продолжение, ✕ «Убрать» — как было. Куда вести — подсказка в «✎ править»; то же — «Дальше» в Пульте и /life дальше',
        '📱 Свернула Safari посреди ответа — допишется на сервере и встанет само',
        '✎ «Править» снова работает на постах GC: «+ бит» — в конец, а не под шапку; «Отсюда заново», «Притормози», «Из свайпов» и 💬 у старых постов — видят весь текст',
        '🎚 «Темп» больше не просит короткий ответ на длинный пост: сперва ответить на весь, потом шаг дальше',
    ],
    '1.7.1': [
        '🎨 Темы Таверны и Life больше не спорят: «Cappuccino» в списке тем Таверны включает Капучино Life, любая другая тема оттуда — Life ей уступает',
        '🎨 Под списком тем Таверны (Настройки → UI Theme) — плитки тем Life',
        '🎨 Плитка темы срабатывает сразу и в чате со своей темой (своя тема чата снимается)',
    ],
    '1.7.0': [
        '🧭 Инстинкты по настроению: Внутри → под «Состоянием» — импульсы, какой шаг он склонен сделать сам; сила, 🎲 шанс, лимит',
        '✨ Машина и 🌱 заготовки по гайду, ✓ проверка по чек-листу, ⚗ из Character Chemistry (режимы не про близость)',
        '🎭 Свои настроения («Любопытен», «Тепло»…), 📌 закрепить насовсем, «Ровно»; настроение может ставить сама модель меткой',
        '☕ Капучино и 🌸 Цветочки; низ чата без «слома» во всех темах',
        '📋 Правила сцены: фильтры «все / включённые / выключенные» и «удалить все» с возвратом',
    ],
    '1.6.0': [
        '✎ OOC — два поля списком: 📌 Всегда и ✎ Сейчас, модели в самый конец промпта',
        '🤝 Доверие 2.0: ступени с потолком, темп у каждого, режим отношений чата, холодный старт, 🔥 серии и ❄ застой, соперник, «Что о тебе думают»',
        '🕊 Шрам можно простить; у глубокого — «что нужно, чтобы зажило»',
        '🎭 Маска при свидетелях и кубик «Заметил ли кто-то?» — итог под дымкой, перевернуть, отменить',
        '⤴ ПОВОРОТ под постом, 🚪 закрытая сцена, ⚖ правила и власть места, 🔒 запертая репутация',
        '🔔 колокольчик «ждёт решения», ⭐ подсказка с любой плашки, 📚 в лорбук одной кнопкой, 🗑 корзина удалённого с откатом',
        '🧍 силуэт в «Психике», 🎂 возраст по дате рождения и знак, 🫀 жажда, хмель, холод и жара — с частотой и паузами',
        '🐾 питомцы: раны с заживлением, возраст по дате, «чего хочет», любимое лакомство',
        '🏙 Город: прогноз на 4 дня и реклама дня; 🎉 праздники мира по лорбукам — в Hearthtide и календарь',
        '🗂 Архив: вкладки «Игра» (дни подряд, свайпы, модели, ожидание) и «Репутация» с графиками',
        '💬 Ассистент 2.0: режимы, правка записей, лорбуки карточками, сессии, ветки, варианты, поток, картинки и файлы, память',
        '⚙ поиск по настройкам, «?», «Что-то не так?», уровни, «Лёгкое чтение», подстройка Летописца под модель',
        '🎨 оформление: темы, свой редактор, файл темы, наборы иконок, декор, без эффектов',
    ],
};
// 1.10: по числам, а не по буквам — «1.10» строкой меньше «1.9», и новость не показалась бы
const vcmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
const VER = () => Object.keys(NEWS).sort(vcmp).pop();
export function newsHtml(v = VER()) {
    return `<div class="lf-news"><h3>Life ${esc(v)}</h3><ul>${(NEWS[v] || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul><div class="lf-hint">Всё новое можно выключить в Мир → ⚙ (поиск сверху).</div></div>`;
}
/** После обновления — один раз, когда впервые откроет хаб. 1.8: раньше лист открывался сам через пару секунд после загрузки —
 *  в хаб, которого ещё нет: его никто не видел, а версия уже считалась показанной. */
let fresh = '';
export function newsOnce() {
    const s = A.settings();
    if (!s.setui || typeof s.setui !== 'object') s.setui = {};
    const v = VER();
    if (s.setui.seen === v) return;
    if (!s.setui.seen && !s.chron?.profile) { s.setui.seen = v; A.saveSettings(); return; }   // новая установка — без окна
    fresh = v;
}
function newsShow() {
    if (!fresh) return;
    setTimeout(() => {
        try {
            const host = document.querySelector('#lf-app .lf-sheet-host');
            if (!fresh || !A.ui?.open || !host || host.classList.contains('on')) return;   // открыт другой лист — в следующий раз
            A.openSheet('✨ Что нового', newsHtml(fresh));
            A.settings().setui.seen = fresh; fresh = '';
            A.saveSettings();
        } catch (e) { console.warn('[Life] что нового', e); }
    }, 700);
}

// ───────────── лёгкое чтение ─────────────

export function applyEasy() {
    try { document.body.classList.toggle('lf-easy', !!A?.settings?.().setui?.easy); } catch { /* тесты */ }
}

// ───────────── верх настроек ─────────────

export function setuiTopHtml() {
    const c = A.settings().setui || {};
    return `<div class="lf-set-top">
        <div class="lf-inline"><input type="search" data-in="set-find" placeholder="🔎 найти настройку" autocomplete="off"><button class="lf-btn small ghost" data-act="lo-open" title="Оформление">🎨</button><button class="lf-btn small ghost" data-act="set-news">✨</button><button class="lf-btn small ghost" data-act="set-complain">Что-то не так?</button></div>
        <div class="lf-chips">${Object.entries(LEVELS).map(([k, [ic, l, d]]) => `<button class="lf-chip${c.level === k ? ' on' : ''}" data-act="set-level" data-v="${k}" title="${esc(d)}">${ic} ${l}</button>`).join('')}${c.undo ? '<button class="lf-link" data-act="set-undo">↶ вернуть как было</button>' : ''}</div>
        <label class="lf-switch"><input type="checkbox" data-act="set-easy" ${c.easy ? 'checked' : ''}><span></span>📖 Лёгкое чтение: крупнее, спокойнее, без стекла — и в чате, и здесь</label>
    </div>`;
}

/** После отрисовки: «?» у строк и поиск. */
export function setuiAfter(app) {
    newsShow();
    const form = app?.querySelector?.('.lf-form');
    const find = form?.querySelector('[data-in="set-find"]');
    if (!form || !find) return;
    for (const lab of form.querySelectorAll('.lf-switch')) {
        if (lab.dataset.q) continue;
        lab.dataset.q = '1';
        const span = lab.querySelector('span');
        const tail = span?.nextSibling;
        if (!tail || tail.nodeType !== 3) continue;
        const t = tail.textContent;
        const k = t.search(/:\s|\s—\s/);
        if (k < 6 || t.length - k < 12) continue;
        tail.textContent = t.slice(0, k);
        const hint = document.createElement('small');
        hint.className = 'lf-set-hint';
        hint.textContent = t.slice(k).replace(/^[:\s—]+/, '');
        const q = document.createElement('button');
        q.className = 'lf-set-q';
        q.type = 'button';
        q.textContent = '?';
        q.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); lab.classList.toggle('lf-q-open'); });
        lab.append(q, hint);
    }
    if (!find.dataset.on) {
        find.dataset.on = '1';
        find.addEventListener('input', () => {
            const q = A.norm(find.value);
            for (const row of form.querySelectorAll(':scope > .lf-switch, :scope > .lf-field, :scope > .lf-set-h, :scope > .lf-hint, :scope > .lf-sec')) {
                if (row.closest('.lf-set-top')) continue;
                const hit = !q || A.norm(row.textContent).includes(q);
                row.classList.toggle('lf-hide', !hit);
                if (hit && q && row.classList.contains('lf-switch')) row.classList.add('lf-q-open');
            }
        });
    }
}

export async function setuiClick(act, el) {
    if (!act.startsWith('set-')) return false;
    const s = A.settings();
    if (!s.setui || typeof s.setui !== 'object') s.setui = {};
    switch (act) {
        case 'set-news': A.openSheet('✨ Что нового', newsHtml()); return true;
        case 'set-easy': s.setui.easy = !!el.checked; A.saveSettings(); applyEasy(); return true;
        case 'set-level': {
            const lv = el.dataset.v;
            if (!LEVELS[lv]) return true;
            if (globalThis.confirm?.(`${LEVELS[lv][1]}: ${LEVELS[lv][2]}. Переключить выключатели модулей? Можно будет вернуть как было.`) === false) return true;
            setLevel(lv); A.render?.();
            A.toast('success', `Уровень: ${LEVELS[lv][1]}`, '⚙ Life', { timeOut: 1800 });
            return true;
        }
        case 'set-undo': { const u = s.setui.undo; if (u) { for (const [k, v] of Object.entries(u)) if (s[k] && typeof s[k] === 'object') s[k].on = v; delete s.setui.undo; delete s.setui.level; A.saveSettings(); A.updatePrompt?.(); A.render?.(); } return true; }
        case 'set-complain': {
            A.openSheet('Что-то не так?', `<div class="lf-hint">Опиши своими словами: «модель забывает шрамы», «слишком много плашек под постом», «он всё время голодный». Ассистент посмотрит выключатели Life и предложит, что поменять, — карточками, каждую можно отменить.</div>
                <textarea rows="4" data-in="set-why" placeholder="что не так"></textarea><button class="lf-btn primary full" data-act="set-complain-go">Спросить ассистента</button>`);
            return true;
        }
        case 'set-complain-go': {
            const t = (el.closest('.lf-sheet') || document).querySelector('[data-in="set-why"]')?.value?.trim();
            if (!t) return true;
            A.closeSheet?.();
            await A.aideAsk?.(`Что-то не так: ${t}\n\nПосмотри выключатели Life и состояние. Предложи, что поменять (карточками set, ooc или rec), и коротко — почему так происходит.`, 'Что-то не так');
            return true;
        }
    }
    return false;
}
