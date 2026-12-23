// Разбор ошибок: красная плашка таверны → карточка по-русски, что случилось и что делать.
// Идея — из Error Companion (Kitima); тексты и правила свои. Объясняет питомец, если он есть.

import { icon } from './icons.js';

let A = null;
const seen = new Map();

const RULES = [
    {
        id: 'server', re: /could not be saved|check the server connection|csrf token|server cannot be reached|is the server running/i,
        title: 'Таверна не достучалась до своего сервера',
        what: 'Страница не смогла отправить данные серверу ST — последние настройки или сообщение могли не сохраниться.',
        fix: ['Скопируй набранный текст, чтобы не потерять.', 'Обнови страницу — чаще всего этого хватает.', 'Повторяется — в Termius: docker ps и docker logs sillytavern --tail 50.', 'Проверь место на диске: df -h.'],
    },
    {
        id: 'auth', re: /\b40[13]\b|unauthori[sz]ed|invalid.{0,20}(api[ _-]?key|token)|incorrect api key|permission[ _]denied|forbidden|api key not valid/i,
        title: 'Ключ не подходит',
        what: 'Провайдер не принял ключ API или у ключа нет доступа к этой модели.',
        fix: ['Проверь ключ в «Подключении» (вилка сверху).', 'Модель может быть недоступна на твоём тарифе или в регионе.', 'Для Google: включён ли Generative Language API у проекта ключа.'],
    },
    {
        id: 'money', re: /\b402\b|insufficient.{0,12}(credit|balance|fund|quota)|payment required|out of credits|billing/i,
        title: 'Кончились деньги у провайдера',
        what: 'На счёте провайдера (OpenRouter и т. п.) не хватает баланса на этот запрос.',
        fix: ['Пополни баланс у провайдера.', 'Или переключи профиль на другую модель в пульте → Модель.'],
    },
    {
        id: 'rate', re: /\b429\b|rate.?limit|too many requests|resource.?exhausted|quota exceeded|exceeded your current quota/i,
        title: 'Слишком много запросов',
        what: 'Провайдер притормозил: запросов подряд слишком много или кончилась квота на сегодня.',
        fix: ['Подожди минуту и повтори.', 'Летописец, детали, слухи, Конвейер тоже тратят запросы — лишних агентов можно выключить в пульте.', 'Бесплатная квота Gemini сбрасывается раз в сутки.'],
    },
    {
        id: 'block', re: /prohibited.?content|safety|blocked|content.?filter|moderation|flagged|recitation|finish.?reason.{0,6}(other|safety|content)/i,
        title: 'Ответ съел фильтр',
        what: 'Провайдер заблокировал ответ модерацией — у Gemini так бывает на откровенных или жёстких сценах.',
        fix: ['Свайпни или перегенерируй — часто проходит со второго раза.', 'Чуть смягчи формулировку последнего поста.', 'Для таких сцен держи отдельный профиль с другой моделью.'],
    },
    {
        id: 'context', re: /context.{0,10}(length|window|limit)|maximum context|too many tokens|token limit|prompt is too long|reduce the length|input is too long/i,
        title: 'Промпт не влезает в модель',
        what: 'Всё, что уходит модели (чат, лорбуки, заметки расширений), больше её окна.',
        fix: ['Уменьши Context Size в настройках ответа.', 'Выключи лишние лорбуки и расширения, которые добавляют текст в промпт.'],
    },
    {
        id: 'busy', re: /overloaded|\b50[234]\b|\b529\b|bad gateway|service unavailable|gateway time|upstream|timed? ?out|timeout|internal server error|\b500\b/i,
        title: 'Модель перегружена или не успела',
        what: 'Проблема на стороне провайдера: сервер занят или ответ не пришёл вовремя.',
        fix: ['Повтори через минуту.', 'Если долго — переключись на другой профиль модели.'],
    },
    {
        id: 'empty', re: /empty (response|reply|message)|got an empty|no (response|candidates|content)|returned nothing/i,
        title: 'Пустой ответ',
        what: 'Модель ничего не прислала — часто это тихий фильтр или обрыв.',
        fix: ['Свайпни или перегенерируй.', 'Повторяется — попробуй другой профиль или уменьши контекст.'],
    },
    {
        id: 'model', re: /model.{0,30}(not found|does not exist|is not available|not supported)|no such model|unknown model|\b404\b/i,
        title: 'Такой модели нет',
        what: 'Модель с этим именем не нашлась — её переименовали, убрали или выбрана не та.',
        fix: ['Выбери модель заново в «Подключении».', 'На OpenRouter названия моделей иногда меняются.'],
    },
    {
        id: 'net', re: /failed to fetch|network ?error|econnreset|enotfound|econnrefused|socket hang up|fetch failed|proxy/i,
        title: 'Нет связи с провайдером',
        what: 'Сервер таверны не смог достучаться до провайдера модели.',
        fix: ['Повтори через минуту.', 'Проверь интернет на сервере и прокси, если он настроен.'],
    },
    {
        id: 'bad', re: /\b400\b|bad request|invalid (request|argument|parameter)|unsupported (parameter|value)/i,
        title: 'Провайдер не понял запрос',
        what: 'Обычно в пресете включено то, что эта модель не поддерживает.',
        fix: ['Попробуй другой пресет или выключи лишние параметры (top_k, reasoning, стоп-слова).', 'Обнови таверну, если давно не обновляла.'],
    },
];

const BRIEF = { server: 'таверна не достучалась до своего сервера', auth: 'ключ не подошёл', money: 'кончились деньги у провайдера', rate: 'слишком много запросов подряд', block: 'ответ съел фильтр провайдера', context: 'не влезло в модель', busy: 'модель перегружена или не успела', empty: 'пустой ответ', model: 'такой модели нет', net: 'нет связи с провайдером', bad: 'провайдер не понял запрос' };
/** Почему запрос не вышел — коротко и словами. Таверна прячет причину внутрь ошибки: наружу идёт одно «API request failed» (1.16.1). */
export function whyOf(e) {
    const all = [];
    for (let x = e, k = 0; x && k < 6; x = x.cause, k++) { const t = String(x?.message ?? x ?? '').replace(/\s+/g, ' ').trim(); if (t) all.unshift(t); }
    const raw = (all.find(t => !/^API request failed\.?$/i.test(t)) || '').replace(/^API request failed:\s*/i, '');
    if (!raw) return 'провайдер отказал и не сказал почему';
    if (/[а-яё]{3}/i.test(raw)) return raw;                                    // это уже наши слова
    if (/load failed|failed to fetch|connection (?:was )?lost|network ?(?:error|connection)|offline/i.test(raw)) return 'связь прервалась';
    const r = RULES.find(x => x.re.test(raw)), own = raw.length > 110 ? `${raw.slice(0, 109).trimEnd()}…` : raw;
    return r ? `${BRIEF[r.id]} (${own})` : own;
}

function plain(v) {
    const d = document.createElement('div');
    d.innerHTML = String(v ?? '');
    return d.textContent || '';
}

export function initErrors(api) {
    A = api;
    const t = globalThis.toastr;
    if (!t || t.__lifeErr) return;
    const wrap = (fn) => function (message, title, ...rest) {
        const out = fn.call(this, message, title, ...rest);
        try { if (A.settings().errHelp !== false) explain(`${plain(title)} ${plain(message)}`); } catch (e) { console.warn('[Life] разбор ошибки', e); }
        return out;
    };
    t.error = wrap(t.error);
    t.__lifeErr = true;
    try { stallInit(); } catch (e) { console.warn('[Life] сторож генерации', e); }
}

// ───────────── 0.88: модель молчит (идея — lumiverse-auto-retry, код свой) ─────────────
// Генерация идёт, а ни слова: ни мыслей, ни текста. Через полторы минуты (или 45 секунд тишины посреди ответа) —
// плашка «Стоп» / «Стоп и заново». Сама ничего не останавливает: думающая модель иногда и правда долго молчит.

const STALL = { gap: 45, flat: 200 };   // сек: пауза посреди ответа; ответ без стрима целиком
let gen = null;
let stallIv = null;
function stallCfg() {
    const s = A.settings();
    if (!s.stall || typeof s.stall !== 'object') s.stall = {};
    if (s.stall.on === undefined) s.stall.on = true;
    if (!Number.isFinite(s.stall.sec)) s.stall.sec = 90;
    return s.stall;
}
function streaming() {
    try { const c = A.ctx(); return c.mainApi === 'openai' ? c.chatCompletionSettings?.stream_openai !== false : true; } catch { return true; }
}
function stallHide() { const el = document.getElementById('lf-err'); if (el?.classList.contains('lf-stall')) el.remove(); }
function stallStop() { gen = null; clearInterval(stallIv); stallIv = null; stallHide(); }
/** Сколько ждать тишины, сек: до первого слова — из настроек, посреди ответа — 45, без стрима — 200. */
export function stallLimit(g, first = 90) { return g.tokens ? STALL.gap : (g.stream ? first : STALL.flat); }
// 1.15.2: до страницы не доходит, а сервер ответ пишет или уже дописал — этим занят Веб-патч (1.4), у него своя плашка.
// Сторож в этот миг советовал «Стоп» — и убивал целый ответ (её случай 23.12, 02:33).
const serverHas = () => { try { const w = globalThis.WebPatch?.state?.(); return !!w && w.phase !== 'live'; } catch { return false; } };
function stallCheck() {
    if (!gen) return;
    if (serverHas()) { gen.last = Date.now(); if (gen.shown) { gen.shown = false; stallHide(); } return; }
    if (gen.shown) return;
    const quiet = (Date.now() - gen.last) / 1000;
    if (quiet < stallLimit(gen, stallCfg().sec)) return;
    gen.shown = true;
    stallShow(Math.round(quiet), gen.tokens > 0);
}
function stallRetry() {
    const c = A.ctx();
    const chat = c.chat || [];
    const last = chat[chat.length - 1];
    if (last && !last.is_user && !last.is_system) { document.querySelector('#chat .mes.last_mes .swipe_right')?.click(); return; }
    try { c.executeSlashCommandsWithOptions?.('/trigger'); } catch (e) { console.warn('[Life] сторож: заново', e); }
}
function stallShow(sec, mid) {
    document.getElementById('lf-err')?.remove();
    const el = document.createElement('div');
    el.id = 'lf-err';
    el.className = 'lf-stall';
    el.innerHTML = `<div class="lf-err-card" role="alert">
        <span class="lf-err-ava">${companion()}</span>
        <div class="lf-err-t">
            <b>Модель молчит уже ${sec} с</b>
            <p>${mid ? 'Начала писать и замолчала — похоже, ответ повис.' : 'Генерация идёт, а не пришло ни слова и ни мысли.'} Думающая модель иногда и правда долго молчит; ждать не хочется — останови.</p>
            <div class="lf-err-acts"><button class="main" data-stall="retry">⏹ Стоп и ↻ заново</button><button data-stall="stop">⏹ Стоп</button><button data-stall="wait">Подождать</button></div>
        </div>
        <button class="lf-err-x" aria-label="Закрыть">${icon('x')}</button>
    </div>`;
    el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-stall], .lf-err-x');
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        const act = b.dataset.stall || 'wait';
        if (act === 'wait') { if (gen) { gen.last = Date.now(); gen.shown = false; } el.remove(); return; }
        el.remove();
        try { A.ctx().stopGeneration?.(); } catch (err) { console.warn('[Life] сторож: стоп', err); }
        if (act === 'retry') setTimeout(stallRetry, 1500);
    });
    document.body.append(el);
    requestAnimationFrame(() => el.classList.add('on'));
}
function stallInit() {
    const { eventSource, eventTypes: E } = A.ctx?.() || {};
    if (!eventSource || !E) return;
    if (E.GENERATION_STARTED) eventSource.on(E.GENERATION_STARTED, (type, _o, dry) => {
        stallStop();
        if (dry || type === 'quiet' || A.settings().enabled === false || stallCfg().on === false) return;
        gen = { at: Date.now(), last: Date.now(), tokens: 0, stream: streaming(), shown: false };
        stallIv = setInterval(stallCheck, 5000);
    });
    if (E.STREAM_TOKEN_RECEIVED) eventSource.on(E.STREAM_TOKEN_RECEIVED, () => {
        if (!gen) return;
        gen.last = Date.now();
        gen.tokens++;
        if (gen.shown) { gen.shown = false; stallHide(); }   // ожила — плашку убрать
    });
    for (const ev of [E.GENERATION_ENDED, E.GENERATION_STOPPED]) if (ev) eventSource.on(ev, stallStop);
}

function explain(text) {
    if (!text.trim() || /✦/.test(text)) return; // свои тосты Life не разбираем
    const rule = RULES.find(r => r.re.test(text));
    if (!rule) return;
    const now = Date.now();
    if (now - (seen.get(rule.id) || 0) < 30000) return;
    seen.set(rule.id, now);
    if (rule.id === 'server') { serverOrNot(rule, text).catch(() => show(rule, text)); return; }
    show(rule, text);
}

// 1.15.1: «не достучалась» чаще всего значит, что айфон усыпил вкладку и порвал её запросы, а сервер жив (её скрин 22.12).
// Поэтому сначала спрашиваю сервер: ответил — пересохраняю настройки и говорю одной строкой. Окно — только если он молчит.
const nap = (ms) => new Promise(r => setTimeout(r, ms));
async function serverUp() {
    for (let k = 0; k < 5; k++) {
        if (k) await nap(1200 * k);
        for (let h = 0; h < 600 && document.visibilityState === 'hidden'; h++) await nap(1000);   // пока её нет — не спрашиваю
        const ac = typeof AbortController === 'function' ? new AbortController() : null, t = setTimeout(() => ac?.abort(), 5000);
        try { if ((await fetch('/csrf-token', { cache: 'no-store', ...(ac ? { signal: ac.signal } : {}) })).ok) return true; } catch { /* ещё нет */ } finally { clearTimeout(t); }
    }
    return false;
}
async function serverOrNot(rule, text) {
    if (/csrf/i.test(text) || !(await serverUp())) { show(rule, text); return; }
    if (/settings/i.test(text)) { try { A.ctx().saveSettingsDebounced?.(); } catch { /* */ } }
    A.toast?.('info', 'Связь моргнула — айфон рвёт её, когда ты выходишь из Safari. Сервер на месте, пересохраняю сам', '✦ Связь', { timeOut: 5000 });
}

function companion() {
    const pets = A.chatMeta()?.pets || [];
    const p = pets.find(x => x.img) || null;
    return p ? `<img src="${A.esc(p.img)}" alt="">` : icon('paw');
}

function show(rule, raw) {
    document.getElementById('lf-err')?.remove();
    const el = document.createElement('div');
    el.id = 'lf-err';
    el.innerHTML = `<div class="lf-err-card" role="alert">
        <span class="lf-err-ava">${companion()}</span>
        <div class="lf-err-t">
            <b>${A.esc(rule.title)}</b>
            <p>${A.esc(rule.what)}</p>
            <ol>${rule.fix.map(f => `<li>${A.esc(f)}</li>`).join('')}</ol>
            <details><summary>Текст ошибки</summary><code>${A.esc(raw.trim().slice(0, 600))}</code></details>
        </div>
        <button class="lf-err-x" aria-label="Закрыть">${icon('x')}</button>
    </div>`;
    el.addEventListener('click', (e) => { if (e.target.closest('.lf-err-x')) el.remove(); });
    document.body.append(el);
    requestAnimationFrame(() => el.classList.add('on'));
    setTimeout(() => { if (el.isConnected && !el.matches(':hover')) el.classList.remove('on'); setTimeout(() => el.remove(), 400); }, 45000);
}
