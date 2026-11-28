// Эпизоды и переходы (0.85, по мотивам «Transitions» из BB UI Regex Pack — код свой). Доп-UI отдельным блоком,
// текст постов не трогается: над первым постом каждой главы Life — карточка «Эпизод N · название · когда · где»,
// а между главами — переход «три часа спустя · Бруклин» (или «на следующий день», «флешбек»). Всё из глав Life
// (место и время Horae, свои и авто-названия глав), без модели и без токенов. Выключается в настройках Life.

let A = null;
export function initEpisodes(api) { A = api; }
const esc = (v) => A.esc(v);

function cfg() {
    const s = A.settings();
    if (!s.episodes || typeof s.episodes !== 'object') s.episodes = {};
    const c = s.episodes;
    if (c.on === undefined) c.on = true;
    if (c.gap === undefined) c.gap = true;
    return c;
}
export const episodesOn = () => !!A?.settings?.().enabled && cfg().on !== false;

/** «22:10» → минуты от полуночи или null. */
const mins = (t) => { const m = String(t || '').match(/(\d{1,2})[:.](\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

/** Сколько прошло между главами — человеческими словами (чистая функция, проверяется тестами). */
export function gapText(prevDate, prevTime, date, time, parse, plural) {
    const a = parse(prevDate), b = parse(date);
    if (!a || !b || isNaN(a) || isNaN(b)) return '';
    const ma = mins(prevTime), mb = mins(time);
    let diff = (b - a) / 60000 + (ma != null && mb != null ? mb - ma : 0);   // минуты
    if (diff < -30) return 'флешбек';
    if (diff < 25) return '';
    const days = Math.round((b - a) / 86400000);
    if (days === 0 || diff < 18 * 60 && days <= 1) {
        const h = Math.round(diff / 60);
        if (h <= 1) return diff < 75 ? 'час спустя' : 'пару часов спустя';
        return `${h} ${plural(h, 'час', 'часа', 'часов')} спустя`;
    }
    if (days === 1) return 'на следующий день';
    if (days < 7) return `через ${days} ${plural(days, 'день', 'дня', 'дней')}`;
    if (days < 28) { const w = Math.round(days / 7); return `через ${w} ${plural(w, 'неделю', 'недели', 'недель')}`; }
    if (days < 330) { const mo = Math.round(days / 30.4); return `через ${mo} ${plural(mo, 'месяц', 'месяца', 'месяцев')}`; }
    const y = Math.round(days / 365.25);
    return `через ${y} ${plural(y, 'год', 'года', 'лет')}`;
}

export function paintEpisode(el, id) {
    const old = el.querySelector(':scope .lf-ep');
    if (!episodesOn() || !A.hasChat()) { old?.remove(); return; }
    let list = [];
    try { list = A.chapters(); } catch { list = []; }
    const k = list.findIndex(ch => ch.start === id);
    if (k < 0 || list.length < 2) { old?.remove(); return; }
    const ch = list[k], prev = list[k - 1];
    const place = ch.loc ? A.placeName(A.locTop(ch.loc)) : '';
    const when = [ch.date, ch.time].filter(Boolean).join(' · ');
    let move = '';
    if (prev && cfg().gap) {
        const g = gapText(prev.endDate, prev.endTime, ch.date, ch.time, A.parseDate, A.plural);
        const newPlace = place && prev.loc && A.placeKey(A.locTop(prev.loc)) !== A.placeKey(A.locTop(ch.loc)) ? place : '';
        move = [g, newPlace].filter(Boolean).join(' · ');
    }
    const title = ch.title && ch.title !== place ? ch.title : '';
    const html = `<div class="lf-own lf-ep">${move ? `<div class="lf-ep-gap"><i></i><span>${esc(move)}</span><i></i></div>` : ''}
        <button class="lf-ep-card" data-act="ep-open" data-start="${ch.start}" title="глава в «Днях»"><small>Эпизод ${k + 1}</small><b>${esc(title || place || 'Без места')}</b>${title && place || when ? `<span>${esc([title ? place : '', when].filter(Boolean).join(' · '))}</span>` : ''}</button></div>`;
    const sig = A.hash(html);
    if (old && old.dataset.sig === sig) return;
    old?.remove();
    const host = el.querySelector('.mes_block') || el;
    host.insertAdjacentHTML('afterbegin', html);
    host.querySelector(':scope > .lf-ep').dataset.sig = sig;
}

export function episodeClick(act, el) {
    if (act !== 'ep-open') return false;
    A.openDays?.(Number(el.dataset.start));
    return true;
}
