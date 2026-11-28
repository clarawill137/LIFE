// Обрезанный блок в конце поста. Модель упёрлась в лимит на середине <details …> (заметки автора, досье,
// портрет) — незакрытый блок глотал всё, что расширения дописывают под постом (Континуити, За кадром из
// ExtBlocks), и в чате оставалось «Подробнее» с сырым кодом внутри. Life срезает с конца поста только
// этот огрызок — последний <details> без </details>, целые блоки не трогает — и перерисовывает пост.
// Чинит после каждого ответа и на открытии чата (последние посты).
//
// 0.18.6: чат сам НЕ сохраняет. Чат у неё ~40 МБ, и сохранение — это весь файл целиком; лишнее сохранение
// сразу после открытия чата (страница ещё переваривает загрузку) на айфоне — лишний пик памяти. Правка живёт
// в памяти и уезжает на сервер со следующим обычным сохранением (новый пост, Летописец, правка).

let A = null;
export function initTidy(api) { A = api; }

const on = () => A.settings().tidy !== false;
/** Посты, которые сейчас дописывает mend.js, — их огрызок не трогать, он сам разберётся. */
export const tidyHold = new Set();

/** Текст без огрызка в конце, или null — если всё цело. Без заглядываний вперёд — один проход. */
export function cutTail(text) {
    const s = String(text || '');
    const re = /<details\b/gi;
    let i = -1, opens = 0, m;
    while ((m = re.exec(s))) { i = m.index; opens++; }
    if (i < 0) return null;
    if (/<\/details>/i.test(s.slice(i))) return null;
    const closes = (s.match(/<\/details>/gi) || []).length;
    if (opens <= closes) return null;
    return { fixed: s.slice(0, i).replace(/\s+$/, ''), tail: s.slice(i) };
}

const rendered = (i) => !!document.querySelector(`#chat .mes[mesid="${i}"]`);

// ───────────── 0.82: &quot; &lt; &gt; от Opus (идея — чистильщики BB UI Regex Pack) ─────────────
// Opus иногда пишет разметку экранированной: «&lt;details&gt;» вместо «<details>» — плашка GC показывается кодом,
// а кавычки — «&quot;». Чиним только ТЕКСТ между тегами: внутри настоящих тегов (атрибуты, инструкция картинки SLAY
// в data-iig-instruction) экранирование законное и остаётся как было.
const entOn = () => A.settings().tidyEnt !== false;
/** Текст с починенными сущностями или null — если чинить нечего. */
export function fixEntities(text) {
    const s = String(text || '');
    if (!/&(?:quot|lt|gt|#34|#60|#62);/i.test(s)) return null;
    let out = '', last = 0, changed = false;
    const dec = (t) => { const r = t.replace(/&quot;|&#34;/gi, '"').replace(/&lt;|&#60;/gi, '<').replace(/&gt;|&#62;/gi, '>'); if (r !== t) changed = true; return r; };
    const re = /<[^<>]*>/g;
    let m;
    while ((m = re.exec(s))) { out += dec(s.slice(last, m.index)) + m[0]; last = m.index + m[0].length; }
    out += dec(s.slice(last));
    return changed ? out : null;
}

/** Починить сущности в посте i (в памяти, без сохранения — как и огрызок). */
export function tidyEnt(i) {
    if (!A || !entOn() || tidyHold.has(i)) return false;
    const c = A.ctx();
    const m = c.chat?.[i];
    if (!m || m.is_user || m.is_system || typeof m.mes !== 'string') return false;
    const fixed = fixEntities(m.mes);
    if (fixed == null) return false;
    const old = m.mes;
    m.mes = fixed;
    if (Array.isArray(m.swipes) && m.swipes[m.swipe_id] === old) m.swipes[m.swipe_id] = fixed;
    const dt = m.extra?.display_text;
    if (typeof dt === 'string') { const f2 = fixEntities(dt); if (f2 != null) m.extra.display_text = f2; }
    if (rendered(i)) {
        try { c.updateMessageBlock?.(i, m); } catch (e) { console.warn('[Life] перерисовать пост', e); }
        try { c.eventSource.emit(c.eventTypes.MESSAGE_UPDATED, i); } catch { /* */ }
    }
    console.info(`[Life] пост #${i}: починила &quot;/&lt;/&gt; (Opus)`);
    return true;
}

/** Починить пост i в памяти: текст, свайп, текст показа ExtBlocks; перерисовать, если он на экране. */
export function tidyMessage(i) {
    try { tidyEnt(i); } catch (e) { console.warn('[Life] сущности', e); }
    if (!A || !on() || tidyHold.has(i)) return false;
    const c = A.ctx();
    const m = c.chat?.[i];
    if (!m || m.is_user || m.is_system || typeof m.mes !== 'string') return false;
    const r = cutTail(m.mes);
    if (!r) return false;
    const old = m.mes;
    m.mes = r.fixed;
    if (Array.isArray(m.swipes) && m.swipes[m.swipe_id] === old) m.swipes[m.swipe_id] = r.fixed;
    const dt = m.extra?.display_text;
    if (typeof dt === 'string') m.extra.display_text = dt.startsWith(old) ? r.fixed + dt.slice(old.length) : dt.replace(r.tail, '');
    if (rendered(i)) {
        try { c.updateMessageBlock?.(i, m); } catch (e) { console.warn('[Life] перерисовать пост', e); }
        // перерисовка стирает то, что скрипты дорисовали в пост (карточки артефактов, плашки) — пусть вернут
        try { c.eventSource.emit(c.eventTypes.MESSAGE_UPDATED, i); } catch { /* */ }
    }
    console.info(`[Life] пост #${i}: срезала обрезанный блок в конце (${r.tail.slice(0, 60)}…)`);
    return true;
}

/** Последние посты чата: починить в памяти (без сохранения — см. выше). */
export async function tidyRecent(n = 40) {
    if (!A || !on()) return 0;
    const chat = A.ctx().chat || [];
    let k = 0;
    for (let i = Math.max(0, chat.length - n); i < chat.length; i++) if (tidyMessage(i)) k++;
    return k;
}
