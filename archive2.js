// Архив 1.6 — две вкладки по мотивам архива TavernOS HUD (alewwi), код свой; см. NOTICE-HUD.md.
// Её выбор 15.12 — пп. 34–35: «Игра» — сколько ты играешь: дни подряд, генерации и свайпы по дням, модели,
// сколько ждёшь ответа (всё из самих сообщений чата: даты отправки, начало и конец генерации, модель); «Репутация» —
// вся история фракций с графиками, за что сдвигалось и что заперто. Запросов к модели нет.

let A = null;
export function initArchive2(api) { A = api; }
const esc = (v) => A.esc(v);

const MONTHS = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };
/** Дата отправки в ST бывает числом, ISO или «December 15, 2026 3:04pm». */
export function parseSend(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return new Date(v);
    const s = String(v).trim();
    const m = s.match(/^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})\s+(\d{1,2}):(\d{2})\s*(am|pm)?/i);
    if (m && MONTHS[m[1].toLowerCase()] !== undefined) {
        let h = +m[4] % 12;
        if ((m[6] || '').toLowerCase() === 'pm') h += 12;
        if (!m[6]) h = +m[4];
        return new Date(+m[3], MONTHS[m[1].toLowerCase()], +m[2], h, +m[5]);
    }
    const t = Date.parse(s);
    return Number.isFinite(t) ? new Date(t) : null;
}
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ms = (a, b) => { const x = parseSend(a), y = parseSend(b); return x && y ? y - x : null; };
const secs = (v) => (v >= 90 ? `${Math.floor(v / 60)} мин ${Math.round(v % 60)} с` : `${Math.round(v)} с`);

/** Сводка игры по сообщениям чата. */
export function playStats(chat = A.chatArr()) {
    const days = new Map();   // день → { gens, swipes, user }
    const models = new Map();
    const waits = [];
    const bump = (k, f, n = 1) => { if (!k) return; const d = days.get(k) || { gens: 0, swipes: 0, user: 0 }; d[f] += n; days.set(k, d); };
    for (const m of chat) {
        if (!m || m.is_system) continue;
        if (m.is_user) { const d = parseSend(m.send_date); if (d) bump(dayKey(d), 'user'); continue; }
        const info = Array.isArray(m.swipe_info) && m.swipe_info.length ? m.swipe_info : [{ send_date: m.send_date, gen_started: m.gen_started, gen_finished: m.gen_finished, extra: m.extra }];
        info.forEach((x, n) => {
            const d = parseSend(x?.gen_started || x?.send_date);
            const k = d ? dayKey(d) : '';
            bump(k, 'gens');
            if (n > 0) bump(k, 'swipes');
            const model = String(x?.extra?.model || '').trim();
            if (model) models.set(model, (models.get(model) || 0) + 1);
            const w = ms(x?.gen_started, x?.gen_finished);
            if (w !== null && w > 0 && w < 30 * 60e3) waits.push(w / 1000);
        });
    }
    const keys = [...days.keys()].sort();
    // дней подряд — по последнему дню игры
    let streak = 0, best = 0, run = 0, prev = null;
    for (const k of keys) {
        const d = new Date(`${k}T12:00:00`);
        run = prev && Math.round((d - prev) / 864e5) === 1 ? run + 1 : 1;
        best = Math.max(best, run); prev = d;
    }
    streak = run;
    const today = dayKey(new Date());
    const last = keys[keys.length - 1] || '';
    const alive = last && Math.round((new Date(`${today}T12:00:00`) - new Date(`${last}T12:00:00`)) / 864e5) <= 1;
    const sorted = waits.slice().sort((a, b) => a - b);
    return {
        days: keys.map(k => ({ k, ...days.get(k) })), streak: alive ? streak : 0, best,
        gens: [...days.values()].reduce((s, d) => s + d.gens, 0), swipes: [...days.values()].reduce((s, d) => s + d.swipes, 0),
        models: [...models.entries()].sort((a, b) => b[1] - a[1]),
        wait: sorted.length ? { avg: sorted.reduce((s, v) => s + v, 0) / sorted.length, med: sorted[Math.floor(sorted.length / 2)], max: sorted[sorted.length - 1], total: sorted.reduce((s, v) => s + v, 0) } : null,
    };
}

export function playHtml() {
    const p = playStats();
    if (!p.days.length) return '<div class="lf-hint">В сообщениях нет дат — таверна их не записала.</div>';
    const num = (v, l) => `<div class="lf-ar-n"><b>${v}</b><small>${l}</small></div>`;
    const last = p.days.slice(-30);
    const mx = Math.max(...last.map(d => d.gens), 1);
    const short = (k) => { const [, m, d] = k.split('-'); return `${+d}.${m}`; };
    return `<div class="lf-ar-nums">${num(p.days.length, A.plural(p.days.length, 'день игры', 'дня игры', 'дней игры'))}${num(p.streak ? `🔥 ${p.streak}` : '—', 'дней подряд сейчас')}${num(p.best, 'рекорд подряд')}${num(p.gens, A.plural(p.gens, 'генерация', 'генерации', 'генераций'))}${num(p.swipes, A.plural(p.swipes, 'свайп', 'свайпа', 'свайпов'))}</div>
    ${A.sec('По дням', 'последние 30: генерации · свайпы')}
    <div class="lf-ar-play">${last.map(d => `<div class="lf-ar-pd" title="${short(d.k)}: генераций ${d.gens}, свайпов ${d.swipes}, твоих постов ${d.user}"><i style="height:${Math.max(4, Math.round((d.gens / mx) * 100))}%"><u style="height:${d.gens ? Math.round((d.swipes / d.gens) * 100) : 0}%"></u></i><small>${short(d.k)}</small></div>`).join('')}</div>
    ${p.wait ? `${A.sec('Ожидание ответа')}<div class="lf-ar-nums">${num(secs(p.wait.avg), 'в среднем')}${num(secs(p.wait.med), 'обычно (медиана)')}${num(secs(p.wait.max), 'дольше всего')}${num(p.wait.total >= 3600 ? `${(p.wait.total / 3600).toFixed(1)} ч` : secs(p.wait.total), 'всего ждала')}</div>` : ''}
    ${p.models.length ? `${A.sec('Модели', 'сколько ответов')}<div class="lf-ar-bars">${p.models.slice(0, 8).map(([m, n]) => `<div class="lf-ar-b"><span><b>${esc(m.split('/').pop())}</b><i><u style="width:${Math.round((n / p.models[0][1]) * 100)}%"></u></i></span><small>${n}</small></div>`).join('')}</div>` : ''}
    <div class="lf-hint">Свайп — второй и следующие варианты одного ответа. Дни — настоящие, по дате отправки, не по истории.</div>`;
}

/** Ряд значений стороны во времени: из нынешнего значения назад по журналу. */
function series(f, side) {
    const log = (f.log || []).filter(l => l.to === side && !l.locked).sort((a, b) => a.mes - b.mes);
    let v = f.to[side]?.v ?? 0;
    const vals = [v];
    for (let k = log.length - 1; k >= 0; k--) { v -= log[k].d; vals.unshift(v); }
    return vals.map(x => ({ v: Math.max(-100, Math.min(100, x)) }));
}
function spark(pts) {
    if (pts.length < 2) return '';
    const W = 220, H = 46, y = (v) => H / 2 - (v / 100) * (H / 2 - 3);
    const step = W / (pts.length - 1);
    const d = pts.map((p, n) => `${n ? 'L' : 'M'}${(n * step).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
    return `<svg class="lf-ar-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="z"/><path d="${d}"/></svg>`;
}

export function repHtml() {
    const fac = A.chatMeta().fac;
    const list = Array.isArray(fac?.list) ? fac.list : [];
    if (!list.length) return '<div class="lf-hint">Фракций пока нет — Мир → Фракции, «Собрать по истории».</div>';
    return list.map(f => `${A.sec(esc(f.name), `${(f.log || []).length} ${A.plural((f.log || []).length, 'сдвиг', 'сдвига', 'сдвигов')}`)}
        ${Object.entries(f.to || {}).map(([n, x]) => `<div class="lf-ar-rep">${A.ava(n, 'xs')}<span><b>${esc(A.shortName(n))}</b> ${esc(x.word || '')} <small>${x.v > 0 ? '+' : ''}${x.v}${x.lock ? ' · 🔒 заперто' : ''}</small></span>${spark(series(f, n))}</div>`).join('')}
        ${(f.log || []).length ? `<div class="lf-fac-log full">${f.log.slice().reverse().map(l => `<button class="${l.locked ? 'lock' : l.d < 0 ? 'neg' : 'pos'}" data-act="jump" data-mes="${l.mes}"><b>${l.locked ? `🔒 ${l.want > 0 ? '+' : ''}${l.want}` : `${l.d > 0 ? '+' : ''}${l.d}`}</b> к ${esc(A.shortName(l.to))}${l.why ? ` — ${esc(l.why)}` : ''} <small>#${l.mes}</small></button>`).join('')}</div>` : ''}`).join('');
}
