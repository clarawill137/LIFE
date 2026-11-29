// Нити из всей истории (0.90; из SunnyMemories «Проанализировать весь чат», «Берём»). Тот же проход, что
// «Найти прожитое во всём чате», только за обещаниями и чеховскими ружьями, которые к концу истории ещё висят.
// Обещания — в Календарь: со сроком — на дату, без срока — «Обещано без срока» (модель держит в уме, к месту).
// Ружья — «Ружья из истории» у Сюжетки. Что в истории уже выполнено, отменено или выстрелило — не берём:
// кусок за куском модель видит, что уже нашлось, и закрывает сделанное. Ничего найденного не стирается само.

let A = null;
export function initThreads(api) { A = api; }

const ui = { busy: false, prog: '', last: '' };
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const words = (t) => String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9 ]/gi, ' ').split(/\s+/).filter(w => w.length > 3).map(w => w.slice(0, 5));
export const sameThread = (a, b) => { const x = new Set(words(a)), y = words(b); return !!x.size && !!y.length && y.filter(w => x.has(w)).length / Math.min(x.size, y.length) >= 0.6; };

export function threadsBtn() {
    if (!A) return '';
    return `<button class="lf-btn full" data-act="thr-scan"${ui.busy ? ' disabled' : ''}>${A.icon('search')} ${ui.busy ? A.esc(ui.prog || 'Читаю историю…') : 'Найти обещания и ружья во всём чате'}</button>${ui.last && !ui.busy ? `<div class="lf-hint">${A.esc(ui.last)}</div>` : ''}`;
}

/** Хроника: события Horae по постам; мало — сами посты (коротко). */
function chronicle() {
    const rows = [];
    for (const e of A.horaeEvents?.() || []) if (e?.event?.summary) rows.push({ i: e.messageIndex, t: `${e.timestamp?.story_date ? `${e.timestamp.story_date}: ` : ''}${e.event.summary}` });
    if (rows.length < 20) {
        const chat = A.chatArr();
        for (let i = 0; i < chat.length; i++) { const m = chat[i]; if ((A.isPost ? A.isPost(m) : m && !m.is_system) && String(m.mes || '').length > 40) rows.push({ i, t: `${m.name}: ${A.cut(A.plainText(m.mes), 420)}` }); }
    }
    return rows.sort((a, b) => a.i - b.i);
}

export const SYS = `Ты внимательный читатель длинной ролевой истории (русский). Тебе дают хронику по номерам постов.
Найди две вещи, которые к концу ЭТОГО куска ещё ВИСЯТ:
1) обещания и договорённости — кто кому что пообещал или с кем о чём договорился (сделать, сводить, научить, вернуть, рассказать, не делать), если в этом же куске их ещё не выполнили и не отменили;
2) чеховские ружья — заметные заложенные детали, которые просят продолжения: тайна, угроза, долг, вещь со смыслом, недоговорённость, подозрение, — если в этом же куске они ещё не выстрелили.
Не выдумывай и не толкуй — только то, что прямо есть в хронике. Мелочь на один вечер (налить чай, перезвонить через минуту) — не бери.
Если что-то из «уже найдено» в этом куске выполнено, отменено или выстрелило — верни его в closed (той же строкой, как дано).
Ответь только JSON: {"promises":[{"t":"кто что обещал, 4–12 слов","who":["имена"],"mes":номер_поста,"due":"ДД.ММ.ГГГГ, если срок назван, иначе пусто"}],"guns":[{"t":"что заложено, 4–12 слов","pay":"чем может выстрелить, 3–8 слов","mes":номер_поста}],"closed":["…"]}`;

/** Ответ модели → без мусора и без дублей с уже найденным. */
export function takeChunk(j, open) {
    const closed = (Array.isArray(j?.closed) ? j.closed : []).map(str).filter(Boolean);
    const isClosed = (t) => closed.some(c => sameThread(c, t) || A.norm(c).includes(A.norm(t)));
    open.p = open.p.filter(x => !isClosed(x.t));
    open.g = open.g.filter(x => !isClosed(x.t));
    for (const r of Array.isArray(j?.promises) ? j.promises : []) {
        const t = str(r?.t).slice(0, 120);
        if (!t || open.p.some(x => sameThread(x.t, t))) continue;
        open.p.push({ t, who: (Array.isArray(r.who) ? r.who : []).map(str).filter(Boolean).slice(0, 4), mes: Number.isInteger(Number(r.mes)) ? Number(r.mes) : null, due: str(r.due) });
    }
    for (const r of Array.isArray(j?.guns) ? j.guns : []) {
        const t = str(r?.t).slice(0, 140);
        if (!t || open.g.some(x => sameThread(x.t, t))) continue;
        open.g.push({ t, pay: str(r.pay).slice(0, 120), mes: Number.isInteger(Number(r.mes)) ? Number(r.mes) : null });
    }
    return open;
}

/** Дата для записи в Календарь: срок из ответа или день поста, где пообещали (тогда «без срока»). */
function whenOf(p) {
    const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const due = p.due ? A.parseDate?.(p.due) : null;
    if (due && !isNaN(due)) return { d: ymd(due), nodue: false };
    let at = null;
    try { at = A.dateAt?.(p.mes); } catch { /* */ }
    if (!at) try { at = A.parseDate?.(A.worldState?.()?.timestamp?.story_date); } catch { /* */ }
    return at && !isNaN(at) ? { d: ymd(at), nodue: true } : null;
}

async function scan(el) {
    const rows = chronicle();
    if (!rows.length) throw new Error('в истории пока нечего читать');
    const parts = [];
    let cur = [], size = 0;
    for (const r of rows) {
        const line = `#${r.i} ${r.t}`;
        if (size + line.length > 9000 && cur.length) { parts.push(cur); cur = []; size = 0; }
        cur.push(line); size += line.length + 1;
    }
    if (cur.length) parts.push(cur);
    if (parts.length > 3 && !confirm(`Прочитать всю историю: ${parts.length} запросов к модели Летописца. Продолжить?`)) return null;
    const cm = A.chatMeta();
    const open = { p: [], g: [] };
    for (let k = 0; k < parts.length; k++) {
        ui.prog = `Читаю ${k + 1} из ${parts.length}…`;
        if (el) el.textContent = ui.prog;
        const have = [...open.p.map(x => x.t), ...open.g.map(x => x.t)].slice(-40).join('; ');
        const out = await A.askModel([{ role: 'system', content: SYS }, { role: 'user', content: `${have ? `Уже найдено и пока висит: ${have}\n\n` : ''}Хроника:\n${parts[k].join('\n')}` }], 1600);
        if (A.chatMeta() !== cm) return null;
        takeChunk(A.extractJson(out), open);
    }
    let np = 0, ng = 0;
    for (const p of open.p) {
        const w = whenOf(p);
        if (!w) continue;
        const id = A.calAdd?.({ t: p.t, d: w.d, kind: 'promise', who: p.who, src: 'scan', mes: p.mes, nodue: w.nodue });
        if (id) np++;
    }
    for (const g of open.g) if (A.arcLooseAdd?.({ t: g.t, pay: g.pay, mes: g.mes, src: 'scan' })) ng++;
    A.saveMeta();
    return { np, ng };
}

export async function threadsClick(act, el) {
    if (act !== 'thr-scan') return false;
    if (ui.busy) return true;
    ui.busy = true; ui.prog = ''; ui.last = '';
    try {
        const r = await scan(el);
        if (r) {
            ui.last = r.np || r.ng ? `Нашлось: обещаний ${r.np} (в Календаре), ружей ${r.ng} (у Сюжетки)` : 'Ничего нового не висит — всё уже записано или сделано';
            A.toast('info', ui.last, '🔎 Нити из истории', { timeOut: 5000 });
        }
    } catch (e) {
        console.warn('[Life] нити', e);
        A.toast('error', String(e?.message || e), 'Нити из истории');
    } finally {
        ui.busy = false; ui.prog = '';
        A.updatePrompt?.();
        A.render();
    }
    return true;
}
