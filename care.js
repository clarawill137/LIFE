// Life — обслуживание: чистка выброшенных рероллов (чат худеет, сохраняется быстрее), копия настроек Life
// (файлом и раз в день на сервер), сколько Life ходил к модели, что и сколько уходит в промпт.

let A = null;
export function initCare(api) { A = api; }

const esc = (v) => A.esc(v);
const mb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} МБ` : `${Math.max(1, Math.round(n / 1024))} КБ`);
/** Грубо: токенов в тексте (русский с разметкой — около 2,7 знака на токен). */
export const tokensOf = (chars) => Math.round((Number(chars) || 0) / 2.7);

// ───────────── разгрузка чата ─────────────
// Таверна шлёт чат целиком после каждого поста. У старых сообщений копится мусор: тексты выброшенных рероллов,
// вторая копия служебного у выбранного варианта (таверна держит её для свайпа — у старых постов свайпать нечего),
// «печати» мыслей модели (уходят обратно только Gemini), варианты Реплик к давним постам и к убранным вариантам.
// Не трогаю: номер выбранного варианта (swipe_id), текст поста, его мысли, сырой текст, Horae, Life — по swipe_id
// и тексту пост узнают закладки, Ангар, Дом, Реплики. Варианты не схлопываю, а опустошаю: номера остаются.

export const KEEPS = [20, 10, 5];
const KEEP = KEEPS[0];
const enc = new TextEncoder();
const B = (v) => { try { return enc.encode(JSON.stringify(v ?? '')).length; } catch { return 0; } };
const curOf = (m) => Math.min(Math.max(0, Number(m?.swipe_id) || 0), Math.max(0, (Array.isArray(m?.swipes) ? m.swipes.length : 1) - 1));
const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
/** Пустая карточка варианта: дата остаётся (по ней Реплики и Кошелёк узнают вариант), служебное — нет. */
function stub(x) {
    const o = { send_date: x?.send_date };
    if (x?.gen_started !== undefined) o.gen_started = x.gen_started;
    if (x?.gen_finished !== undefined) o.gen_finished = x.gen_finished;
    o.extra = {};
    return o;
}
const bare = (x) => obj(x) && (!obj(x.extra) || !Object.keys(x.extra).length) && Object.keys(x).every(k => ['send_date', 'gen_started', 'gen_finished', 'extra'].includes(k));

/** Ключи Реплик (`дата|вариант`), к которым уже нет поста среди последних keep сообщений. */
function repDead(meta, chat, end) {
    const rp = meta?.repliky;
    if (!obj(rp)) return [];
    const live = new Set();
    for (let i = end; i < chat.length; i++) {
        const m = chat[i];
        if (m?.send_date != null) live.add(String(m.send_date));
        if (Array.isArray(m?.swipe_info)) for (const x of m.swipe_info) if (x?.send_date != null) live.add(String(x.send_date));
    }
    return Object.keys(rp).filter(k => {
        const j = k.lastIndexOf('|');
        if (j <= 0) return false;
        const d = k.slice(0, j);
        return !d.startsWith('#') && !live.has(d);
    });
}

/** Что и сколько можно убрать у сообщений старше последних keep. Байты — как в файле (UTF-8). */
export function unloadPlan(keep = KEEP) {
    const chat = A.chatArr();
    const meta = A.ctx().chatMetadata || {};
    const end = Math.max(0, chat.length - keep);
    const p = { keep, end, n: chat.length, total: B(meta), sw: { posts: 0, n: 0, b: 0 }, dup: { n: 0, b: 0 }, think: { n: 0, b: 0 }, sig: { n: 0, b: 0 }, rep: { n: 0, b: 0 } };
    for (let i = 0; i < chat.length; i++) p.total += B(chat[i]) + 1;
    for (let i = 0; i < end; i++) {
        const m = chat[i];
        if (!obj(m)) continue;
        const sw = Array.isArray(m.swipes) ? m.swipes : null, si = Array.isArray(m.swipe_info) ? m.swipe_info : null, cur = curOf(m);
        if (sw && sw.length > 1) {
            let hit = 0;
            for (let k = 0; k < sw.length; k++) {
                if (k === cur) continue;
                let b = typeof sw[k] === 'string' && sw[k] ? B(sw[k]) - 2 : 0;
                if (obj(si?.[k]) && !bare(si[k])) b += Math.max(0, B(si[k]) - B(stub(si[k])));
                if (b > 0) { hit++; p.sw.b += b; }
            }
            if (hit) { p.sw.posts++; p.sw.n += hit; }
        }
        const x = si?.[cur];
        if (obj(x) && obj(x.extra) && Object.keys(x.extra).length) { p.dup.n++; p.dup.b += B(x.extra) - 2; }
        if (typeof m.extra?.reasoning === 'string' && m.extra.reasoning) { p.think.n++; p.think.b += B(m.extra.reasoning) + (m.extra.reasoning_display_text ? B(m.extra.reasoning_display_text) : 0); }
        if (m.extra?.reasoning_signature) { p.sig.n++; p.sig.b += B(m.extra.reasoning_signature); }
    }
    const rp = meta.repliky;
    for (const k of repDead(meta, chat, end)) { p.rep.n++; p.rep.b += B(rp[k]) + B(k); }
    return p;
}

/** Мысли поста — пусто, как кнопка таверны «удалить мысли» (reasoning = '', без типа и длительности). */
function dropThink(x) {
    if (!obj(x) || typeof x.reasoning !== 'string' || !x.reasoning) return false;
    x.reasoning = '';
    delete x.reasoning_type; delete x.reasoning_duration; delete x.reasoning_display_text;
    return true;
}

/** Разгрузить. what = { sw, dup, think, sig, rep }. Возвращает, сколько чего убрано. */
export async function unloadApply(keep = KEEP, what = { sw: true, dup: true, think: true, sig: true, rep: true }) {
    const chat = A.chatArr();
    const meta = A.ctx().chatMetadata || {};
    const end = Math.max(0, chat.length - keep);
    const r = { sw: 0, dup: 0, think: 0, sig: 0, rep: 0 };
    for (let i = 0; i < end; i++) {
        const m = chat[i];
        if (!obj(m)) continue;
        const sw = Array.isArray(m.swipes) ? m.swipes : null, si = Array.isArray(m.swipe_info) ? m.swipe_info : null, cur = curOf(m);
        if (what.sw && sw && sw.length > 1) for (let k = 0; k < sw.length; k++) {
            if (k === cur) continue;
            let hit = false;
            if (typeof sw[k] === 'string' && sw[k]) { sw[k] = ''; hit = true; }
            if (si && obj(si[k]) && !bare(si[k])) { si[k] = stub(si[k]); hit = true; }
            if (hit) r.sw++;
        }
        if (what.dup && obj(si?.[cur]) && obj(si[cur].extra) && Object.keys(si[cur].extra).length) { si[cur].extra = {}; r.dup++; }
        if (what.think && dropThink(m.extra)) { r.think++; dropThink(si?.[cur]?.extra); }
        if (what.sig) {
            if (m.extra?.reasoning_signature) { delete m.extra.reasoning_signature; r.sig++; }
            if (si) for (const x of si) if (obj(x?.extra) && x.extra.reasoning_signature) delete x.extra.reasoning_signature;
        }
    }
    if (what.rep && obj(meta.repliky)) for (const k of repDead(meta, chat, end)) { delete meta.repliky[k]; r.rep++; }
    try { await A.ctx().saveChat?.(); } catch (e) { console.warn('[Life] разгрузка: сохранить чат', e); throw e; }
    return r;
}

// ───────────── 1.9: служебное — само ─────────────
// Рабочий чат дорос до 66 МБ, и таверна шлёт его целиком 7–8 раз за один ход: каждый раз телефон собирает строку на 66
// миллионов знаков. Половина старых постов в файле — не текст, а его копии: у выбранного варианта — второй экземпляр
// служебного, у отвергнутых — «сырой» и «показанный» двойники их же текста и шифрованные печати мыслей. Их и убираю сама,
// когда пост уходит дальше последних 20. Сами тексты вариантов, мысли и всё видимое — не трогаю: это только руками выше.
const TWINS = ['reproRaw', 'display_text', 'reasoning_signature'];
const same = (a, b) => { try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; } };
/** Печати нужны только Gemini (таверна возвращает ему свежие). */
const needSig = () => /makersuite|vertexai/i.test(String(A.ctx().chatCompletionSettings?.chat_completion_source || ''));

/** Служебные копии у постов старше последних keep. apply=false — только посчитать. → { b: байт, n: постов } */
export function twins(keep = KEEP, apply = false) {
    const chat = A.chatArr();
    const end = Math.max(0, chat.length - keep), sig = !needSig();
    const r = { b: 0, n: 0 };
    for (let i = 0; i < end; i++) {
        const m = chat[i];
        if (!obj(m)) continue;
        const si = Array.isArray(m.swipe_info) ? m.swipe_info : [], cur = curOf(m);
        let b = 0;
        si.forEach((x, k) => {
            if (!obj(x?.extra)) return;
            for (const key of Object.keys(x.extra)) {
                const v = x.extra[key];
                const dead = k === cur ? (key in (m.extra || {}) && same(v, m.extra[key])) || (key === 'reasoning_signature' && sig) : TWINS.includes(key) && (key !== 'reasoning_signature' || sig);
                if (!dead) continue;
                b += B(v) + key.length + 4;
                if (apply) delete x.extra[key];
            }
        });
        if (sig && m.extra?.reasoning_signature) { b += B(m.extra.reasoning_signature) + 24; if (apply) delete m.extra.reasoning_signature; }
        if (b) { r.b += b; r.n++; }
    }
    return r;
}

const AUTO_MIN = 400 * 1024;   // мелочь копим: ради неё чат лишний раз не сохранять
/** Чат открыт, всё улеглось — убрать копии у старых постов. Выключатель — Мир → ⚙ → «Разгрузка чата». */
export async function careAuto() {
    if (A.settings().careAuto === false || !A.hasChat?.()) return 0;
    const chat = A.chatArr(), id = A.ctx().chatId;
    if (chat.length <= KEEP || document.body?.dataset?.generating) return 0;
    if (twins(KEEP).b < AUTO_MIN) return 0;
    if (A.ctx().chatId !== id || A.chatArr() !== chat) return 0;
    const r = twins(KEEP, true);
    await A.ctx().saveChat?.();
    A.toast('info', `Чат легче на ~${mb(r.b)}: у старых постов убрала служебные копии. Тексты, варианты и мысли — на месте.<br><small>Выключить — Мир → ⚙ → «Разгрузка чата»</small>`, '✦ Life', { timeOut: 7000, escapeHtml: false });
    return r.b;
}

/** Где лежит файл чата на сервере (для копии командой в Termius). */
function chatFile() {
    const c = A.ctx();
    const id = c.getCurrentChatId?.() || c.chatId;
    if (!id) return null;
    if (c.groupId) return { path: `group chats/${id}.jsonl`, id: String(id) };
    const av = c.characters?.[c.characterId]?.avatar;
    return av ? { path: `chats/${String(av).replace(/\.[^.]+$/, '')}/${id}.jsonl`, id: String(id) } : null;
}
export function backupCmd() {
    const f = chatFile();
    if (!f) return '';
    const safe = f.id.replace(/[^\w.@-]+/g, '_').slice(0, 60) || 'chat';
    return `docker cp "sillytavern:/home/node/app/data/default-user/${f.path}" "/root/${safe}-$(date +%F-%H%M).jsonl"`;
}

const PARTS = ['sw', 'dup', 'think', 'sig', 'rep'];
const unl = { keep: KEEP, what: { sw: true, dup: true, think: true, sig: true, rep: true }, plan: null };

/** Галочку в листе разгрузки переключили — пересчитать надпись на кнопке. */
export function unloadInput(el) {
    if (!el?.dataset?.unl) return false;
    unl.what[el.dataset.unl] = !!el.checked;
    const p = unl.plan, go = el.closest('.lf-sheet')?.querySelector('[data-act="care-unload-go"]');
    if (!p || !go) return true;
    const sum = PARTS.reduce((a, k) => a + (unl.what[k] ? p[k].b : 0), 0);
    delete go.dataset.sure;
    go.disabled = !sum;
    go.innerHTML = `${A.icon('feather')} ${sum ? `Разгрузить — минус ~${mb(sum)}` : 'Ничего не выбрано'}`;
    return true;
}

function unloadSheet() {
    const p = unl.plan;
    const sum = PARTS.reduce((a, k) => a + (unl.what[k] ? p[k].b : 0), 0);
    const row = (k, title, hint) => `<label class="lf-unl-row${p[k].b ? '' : ' off'}"><input type="checkbox" data-unl="${k}"${unl.what[k] && p[k].b ? ' checked' : ''}${p[k].b ? '' : ' disabled'}>
        <span><b>${title}</b> — ${p[k].b ? `~${mb(p[k].b)}` : 'нет'}<small>${hint}</small></span></label>`;
    const cmd = backupCmd();
    A.openSheet(`${A.icon('feather')} Разгрузить чат`, `<div class="lf-unl">
        <div class="lf-hint">Чат весит ~${mb(p.total)} — таверна отправляет его целиком после каждого поста. Текст ролки, выбранные варианты, мысли и всё, что видно в постах, остаются. Чищу у сообщений старше последних
            <span class="lf-unl-keep">${KEEPS.map(n => `<button class="lf-chip${n === unl.keep ? ' on' : ''}" data-act="care-unload" data-keep="${n}">${n}</button>`).join('')}</span></div>
        ${row('sw', 'Выброшенные рероллы', `${p.sw.n ? `${p.sw.n} ${A.plural(p.sw.n, 'вариант', 'варианта', 'вариантов')} у ${p.sw.posts} ${A.plural(p.sw.posts, 'поста', 'постов', 'постов')}. ` : ''}Номера вариантов не меняю — закладки, Ангар, Дом и Реплики не слетят.`)}
        ${row('dup', 'Вторые копии служебного', 'Таверна держит у поста копию его мыслей и сырого текста на случай свайпа; у старых постов свайпать уже нечего. Оригиналы остаются в посте.')}
        ${row('think', 'Мысли модели', 'Свёрнутые «думал N с» у давних постов: в промпт они не идут (таверна берёт только свежие), Life их не читает. Текст постов — на месте.')}
        ${row('sig', 'Печати мыслей', 'Шифрованные подписи к мыслям модели. Таверна возвращает их только Gemini, у Claude они просто лежат. Сами мысли остаются.')}
        ${row('rep', 'Старые Реплики', 'Варианты реплик к давним постам и к уже убранным вариантам — к ним не вернуться.')}
        ${cmd ? `<div class="lf-field"><label>Сначала копия — в Termius, одной строкой</label><textarea class="lf-unl-cmd" readonly rows="4">${esc(cmd)}</textarea>
            <button class="lf-btn ghost full" data-act="care-unload-copy">${A.icon('layers')} Скопировать команду</button></div>` : ''}
        <button class="lf-btn primary full" data-act="care-unload-go"${sum ? '' : ' disabled'}>${A.icon('feather')} ${sum ? `Разгрузить — минус ~${mb(sum)}` : 'Чистить нечего'}</button>
    </div>`);
}

// ───────────── копия настроек ─────────────

const DAY = /^\d{4}-\d\d-\d\d$/;
const stamp = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

export function settingsDump() {
    const s = { ...A.settings() };
    delete s.calls;
    if (s.stats && typeof s.stats === 'object') {   // старый счёт вызовов лежал здесь же — он не настройка
        s.stats = Object.fromEntries(Object.entries(s.stats).filter(([k]) => !DAY.test(k)));
        if (!Object.keys(s.stats).length) delete s.stats;
    }
    return JSON.stringify({ life: A.version, at: new Date().toISOString(), settings: s });
}

const b64 = (text) => { const bytes = new TextEncoder().encode(text); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };
const slotName = (n) => `life_backup_${n}.json`;

/** Раз в день — копия настроек Life на сервер (семь файлов по дням недели, по кругу). */
export async function backupAuto() {
    const s = A.settings();
    if (s.backupDay === stamp()) return false;
    const name = slotName(new Date().getDay());
    const r = await fetch('/api/files/upload', { method: 'POST', headers: A.ctx().getRequestHeaders(), body: JSON.stringify({ name, data: b64(settingsDump()) }) });
    if (!r.ok) throw new Error(`копия настроек не загрузилась (${r.status})`);
    s.backupDay = stamp();
    A.saveSettings();
    return true;
}

/** Какие копии лежат на сервере: [{ n, at, life, size, data }] — свежие первыми. */
export async function backupList() {
    const out = [];
    for (let n = 0; n < 7; n++) {
        try {
            const r = await fetch(`/user/files/${slotName(n)}?t=${Date.now()}`, { cache: 'no-store' });
            if (!r.ok) continue;
            const text = await r.text();
            const j = JSON.parse(text);
            if (j?.settings) out.push({ n, at: j.at, life: j.life, size: text.length, data: j });
        } catch { /* нет такой */ }
    }
    return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/** Вернуть настройки из копии (объект { settings }). Статистика и отметка копии — текущие. */
export function settingsRestore(dump) {
    const src = dump?.settings;
    if (!src || typeof src !== 'object' || Array.isArray(src)) throw new Error('это не копия настроек Life');
    const s = A.settings();
    const keep = { calls: { ...Object.fromEntries(Object.entries(s.stats && typeof s.stats === 'object' ? s.stats : {}).filter(([k]) => DAY.test(k))), ...(s.calls || {}) }, backupDay: s.backupDay };
    for (const k of Object.keys(s)) delete s[k];
    Object.assign(s, JSON.parse(JSON.stringify(src)), keep);
    A.saveSettings();
    return Object.keys(src).length;
}

function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ───────────── вид (Мир → ⚙) ─────────────

const LABELS = { index: 'прочее', reply: 'не пропусти', rules: 'правила сцены', see: 'покажи им', days: 'дни', fix: 'правки поста', draft: 'черновик', fresh: 'свежесть', agenda: 'закулисье', shots: 'кадры', twists: 'твисты', inner: 'мысли', sim: 'жизнь', arcs: 'сюжетка', slip: 'ляп-фикс', hurt: 'травмы', people: 'люди', canon: 'канон', habits: 'привычки', lang: 'языки', ooc: 'OOC', steps: 'прожитое', shards: 'осколки', skip: 'перемотка', cal: 'календарь', route: 'дорога', ambient: 'запахи', mend: 'дописать пост', ties: 'шкалы пары', vault: 'секреты', saga: 'главы хроники', personas: 'персоны', meet: 'знакомства' };

export function statsHtml() {
    const all = A.settings();
    // до 0.62 счёт лежал в stats вперемешку с выключателем «Своих статов» — дни оттуда читаем тоже
    const st = { ...Object.fromEntries(Object.entries(all.stats && typeof all.stats === 'object' ? all.stats : {}).filter(([k]) => DAY.test(k))), ...(all.calls || {}) };
    const days = Object.keys(st).sort().reverse();
    if (!days.length) return '<div class="lf-hint">Пока пусто — счёт пойдёт с первого вызова.</div>';
    return days.slice(0, 3).map((d, k) => {
        const rows = Object.entries(st[d]).sort((a, b) => (b[1].i + b[1].o) - (a[1].i + a[1].o));
        const sum = rows.reduce((a, [, r]) => ({ n: a.n + r.n, i: a.i + r.i, o: a.o + r.o }), { n: 0, i: 0, o: 0 });
        return `<details class="lf-more"${k ? '' : ' open'}><summary>${k ? esc(d) : 'сегодня'} — ${sum.n} ${A.plural(sum.n, 'вызов', 'вызова', 'вызовов')}, ~${tokensOf(sum.i).toLocaleString('ru')} токенов туда и ~${tokensOf(sum.o).toLocaleString('ru')} обратно</summary>
            <div class="lf-stats">${rows.map(([l, r]) => `<div><b>${esc(LABELS[l] || l)}</b><span>${r.n}×</span><span>~${tokensOf(r.i).toLocaleString('ru')} → ~${tokensOf(r.o).toLocaleString('ru')}</span></div>`).join('')}</div></details>`;
    }).join('');
}

/** Что уходит модели: по блокам, с размером. parts — [{ label, text }]. */
export function promptHtml(parts) {
    const list = (parts || []).filter(p => p?.text);
    if (!list.length) return '<div class="lf-hint">Сейчас Life ничего не добавляет в промпт.</div>';
    const total = list.reduce((a, p) => a + p.text.length, 0);
    return `<div class="lf-hint">Всего ~${tokensOf(total).toLocaleString('ru')} токенов в конец каждого промпта, блоков — ${list.length}. Самые тяжёлые — сверху; тап — посмотреть текст.</div>
        ${[...list].sort((a, b) => b.text.length - a.text.length).map(p => `<details class="lf-more"><summary><b>${esc(p.label)}</b> — ~${tokensOf(p.text.length).toLocaleString('ru')} (${Math.round(p.text.length / total * 100)}%)</summary><pre class="lf-pre">${esc(p.text)}</pre></details>`).join('')}`;
}

export function careHtml() {
    const n = A.chatArr().length;
    return `<div class="lf-care">
        <div class="lf-field"><label>Разгрузка чата</label>
            <div class="lf-hint">Таверна сохраняет чат целиком после каждого поста — чем он легче, тем быстрее. Убираю выброшенные рероллы и служебные копии у старых сообщений; текст ролки, выбранные варианты и мысли остаются.${n > KEEP ? '' : ` Сейчас сообщений ${n} — последние ${KEEP} не трогаю, чистить нечего.`}</div>
            ${n > KEEP ? `<button class="lf-btn full" data-act="care-unload">${A.icon('feather')} Разгрузить чат…</button>` : ''}
            <label class="lf-switch"><input type="checkbox" data-set="careAuto" ${A.settings().careAuto !== false ? 'checked' : ''}><span></span>Служебные копии у старых постов убирать самой <small>(двойники текста и печати мыслей; варианты и мысли остаются)</small></label></div>
        <div class="lf-field"><label>Копия настроек Life <small>(люди, места, голоса, эмоции, герои — всё, что не в чате)</small></label>
            <div class="lf-hint">Раз в день копия сама уходит на сервер (семь последних дней)${A.settings().backupDay ? ` — последняя ${esc(A.settings().backupDay)}` : ''}.</div>
            <div class="lf-actions"><button class="lf-btn" data-act="care-export">${A.icon('upload')} Скачать</button><button class="lf-btn ghost" data-act="care-copies">Копии на сервере…</button><label class="lf-btn ghost">Из файла…<input type="file" accept=".json,application/json" data-in="care-file" hidden></label></div></div>
    </div>`;
}

export async function careClick(act, el) {
    if (!act.startsWith('care-')) return false;
    switch (act) {
        case 'care-swipes':
        case 'care-unload': {
            if (el?.dataset?.keep) unl.keep = Number(el.dataset.keep) || KEEP;
            const sheet = el?.closest?.('.lf-sheet');
            sheet?.querySelectorAll('[data-unl]').forEach(c => { if (!c.disabled) unl.what[c.dataset.unl] = c.checked; });
            await A.withBusy(el, async () => { unl.plan = unloadPlan(unl.keep); }, 'Считаю…');
            unloadSheet();
            return true;
        }
        case 'care-unload-copy': {
            const t = backupCmd();
            try { await navigator.clipboard.writeText(t); A.toast('success', 'Команда скопирована — вставь в Termius', '✦ Life', { timeOut: 2500 }); }
            catch { const ta = el.closest('.lf-sheet')?.querySelector('.lf-unl-cmd'); ta?.focus(); ta?.select(); A.toast('info', 'Выделила — скопируй вручную', '✦ Life', { timeOut: 2500 }); }
            return true;
        }
        case 'care-unload-go': {
            const sheet = el.closest('.lf-sheet');
            sheet?.querySelectorAll('[data-unl]').forEach(c => { if (!c.disabled) unl.what[c.dataset.unl] = c.checked; });
            const what = { ...unl.what };
            if (!Object.values(what).some(Boolean)) { A.toast('info', 'Ничего не выбрано', '✦ Life', { timeOut: 2000 }); return true; }
            if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.textContent = 'Точно? Вернуть будет нельзя — тапни ещё раз'; return true; }
            const p = unl.plan || unloadPlan(unl.keep);
            const freed = PARTS.reduce((a, k) => a + (what[k] ? p[k].b : 0), 0);
            let r = null;
            try { await A.withBusy(el, async () => { r = await unloadApply(unl.keep, what); }, 'Разгружаю…'); }
            catch (e) { A.toast('warning', `Не сохранилось: ${esc(String(e?.message || e))}`, '✦ Life', { timeOut: 5000 }); return true; }
            unl.plan = null;
            A.closeSheet();
            A.toast('success', `Чат легче на ~${mb(freed)}${r?.sw ? ` · вариантов: ${r.sw}` : ''}${r?.rep ? ` · реплик: ${r.rep}` : ''}`, '✦ Life', { timeOut: 4500 });
            A.render();
            return true;
        }
        case 'care-export': download(`life-settings-${stamp()}.json`, settingsDump()); return true;
        case 'care-copies': {
            let list = [];
            await A.withBusy(el, async () => { list = await backupList(); }, 'Смотрю…');
            care.copies = list;
            A.openSheet(`${A.icon('clock')} Копии настроек`, list.length ? `<div class="lf-hint">Вернуть — настройки Life станут как в копии (то, что в чатах, не меняется). Потом обнови страницу.</div>
                ${list.map((c, k) => `<button class="lf-btn full" data-act="care-restore" data-n="${k}">${esc(String(c.at || '').slice(0, 16).replace('T', ' '))} · Life ${esc(c.life || '?')} · ${mb(c.size)}</button>`).join('')}` : '<div class="lf-hint">На сервере копий пока нет — первая появится сегодня.</div>');
            return true;
        }
        case 'care-restore': {
            const c = care.copies?.[Number(el.dataset.n)];
            if (!c) return true;
            if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.classList.add('primary'); el.textContent = 'Точно вернуть эту копию? Тапни ещё раз'; return true; }
            try { settingsRestore(c.data); A.closeSheet(); A.toast('success', 'Настройки возвращены — обнови страницу', '✦ Life', { timeOut: 6000 }); }
            catch (e) { A.toast('warning', esc(String(e?.message || e)), '✦ Life', { timeOut: 4000 }); }
            return true;
        }
    }
    return true;
}
const care = { copies: [] };

/** Файл с копией выбрали. */
export async function careInput(el) {
    if (el?.dataset?.in !== 'care-file' || !el.files?.[0]) return false;
    try {
        const j = JSON.parse(await el.files[0].text());
        settingsRestore(j);
        A.toast('success', 'Настройки из файла возвращены — обнови страницу', '✦ Life', { timeOut: 6000 });
    } catch (e) { A.toast('warning', esc(String(e?.message || e)), '✦ Life', { timeOut: 4000 }); }
    el.value = '';
    return true;
}
