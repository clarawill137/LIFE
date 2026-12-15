// ⭐ Разовая подсказка с любой плашки (1.6) — по мотивам «разовой подсказки» TavernOS HUD (alewwi), код свой;
// см. NOTICE-HUD.md. Её выбор 15.12 — п. 22.
// В шапке хаба — ⭐. Включила — тап по любой плашке хаба (секрет, ружьё, вкус, новость, строка дня…) отправляет её
// модели в следующий ответ (и в его свайпы), как разовую команду. Очередь — до трёх, видна над полем ввода, ✕ снимает.
// Новое сообщение снимает подсказки (как команды «сейчас» — cue.js).

let A = null;
let mode = false;
const SRC = '⭐';
const MAX = 3;
export function initStar(api) {
    A = api;
    try {
        document.addEventListener('click', onCapture, true);
        document.addEventListener('focusin', (ev) => { if (ev.target?.id === 'send_textarea') paintStarBar(); }, true);
    } catch { /* тесты */ }
}
const esc = (v) => A.esc(v);
const on = () => !!A && A.settings().enabled !== false && A.settings().star?.on !== false;

function list() { try { return (A.chatMeta().cues?.list || []).filter(x => x.src === SRC); } catch { return []; } }

/** Текст плашки: самый маленький блок вокруг тапа, где есть смысл (8–400 знаков). */
export function plateText(target, stop) {
    let el = target;
    while (el && el !== stop) {
        const t = String(el.innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (t.length >= 8 && (el.offsetWidth === undefined || el.offsetWidth >= 120)) return t.slice(0, 400);
        el = el.parentElement;
    }
    return '';
}

/** Взвести подсказку: в очереди не больше трёх — старая уходит. */
export function starAdd(text) {
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!text) return false;
    const cm = A.chatMeta();
    const cur = list();
    if (cur.some(x => x.text.includes(text))) return false;
    if (cur.length >= MAX && cm.cues?.list) cm.cues.list = cm.cues.list.filter(x => x !== cur[0]);
    A.cueSet?.({ key: `star:${A.hash(text)}`, text: `учесть в этом ответе: «${text}»`, once: true, src: SRC });
    paintStarBar();
    return true;
}

function onCapture(ev) {
    if (!mode) return;
    const app = document.getElementById('lf-app');
    const body = app?.querySelector('.lf-body');
    if (!body || !body.contains(ev.target)) return;
    if (ev.target.closest('input, textarea, select, .lf-star-keep')) return;
    const t = plateText(ev.target, body);
    if (!t) return;
    ev.preventDefault(); ev.stopPropagation();
    if (starAdd(t)) A.toast('info', `Уйдёт модели в следующий ответ (${list().length}/${MAX})`, '⭐ Подсказка', { timeOut: 1600 });
    else A.toast('info', 'Уже в очереди', '⭐ Подсказка', { timeOut: 1200 });
}

/** Кнопка в шапке хаба (hud2 вешает после каждого render). */
export function starHead(app) {
    if (!on()) { app.querySelector('.lf-star-b')?.remove(); return; }
    const r = app.querySelector('.lf-top-r');
    if (!r) return;
    let b = r.querySelector('.lf-star-b');
    if (!b) {
        b = document.createElement('button');
        b.className = 'lf-star-b lf-star-keep';
        b.title = '⭐ Подсказка: тап по любой плашке — модели в следующий ответ';
        b.textContent = '⭐';
        b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); mode = !mode; app.classList.toggle('lf-starmode', mode); b.classList.toggle('on', mode); if (mode) A.toast('info', 'Тапни плашку — она уйдёт модели в следующий ответ. Ещё раз ⭐ — выключить', '⭐ Подсказка', { timeOut: 2600 }); });
        r.prepend(b);
    }
    b.classList.toggle('on', mode);
    app.classList.toggle('lf-starmode', mode);
}

/** Очередь над полем ввода. */
export function paintStarBar() {
    let form = null;
    try { form = document.getElementById('form_sheld'); } catch { return; }
    let bar = document.getElementById('lf-starq');
    const l = on() && A.hasChat?.() ? list() : [];
    if (!form || !l.length) { bar?.remove(); return; }
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'lf-starq';
        bar.addEventListener('pointerdown', (ev) => { if (ev.target.closest('button')) ev.preventDefault(); });
        bar.addEventListener('click', (ev) => {
            const b = ev.target.closest('[data-sq]');
            if (!b) return;
            ev.preventDefault(); ev.stopPropagation();
            const cm = A.chatMeta();
            if (cm.cues?.list) cm.cues.list = cm.cues.list.filter(x => !(x.src === SRC && x.key === b.dataset.sq));
            A.saveMeta(); A.updatePrompt?.(); paintStarBar();
        });
    }
    if (bar.parentElement !== form) form.prepend(bar);
    const html = `<b>⭐ ${l.length}/${MAX}</b>${l.map(x => `<span>${esc(A.cut(x.text.replace(/^учесть в этом ответе: /, ''), 46))}<button type="button" data-sq="${esc(x.key)}" title="убрать">✕</button></span>`).join('')}`;
    if (bar.dataset.sig !== A.hash(html)) { bar.innerHTML = html; bar.dataset.sig = A.hash(html); }
}

export const starCount = () => list().length;
