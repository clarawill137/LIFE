// Карта по мотивам BB Interactive Map (0.84, код свой): у мест появляются проходы (дверь, лестница, переулок…),
// угроза цветом (🟢 спокойно · 🟡 настороже · 🔴 опасно), поля места по этому чату (атмосфера, кто бывает, вещи,
// настроение, кто как относится, мысли героев), другие имена места (алиасы) и архив всех мест с поиском,
// переименованием и «вернуться и обновить». Всё дописывает Летописец в своём же запросе (ключ map), раз в N ответов,
// сразу или «с просмотром» (тогда — во входящие, принять/отклонить). Неясно из текста — честное «не знаю»: поле
// пустое, а не выдуманное. Проходы — география, общие для чатов эпохи (у места в реестре); угроза и поля — у чата.
// Ничего не стирается по счёту: у угрозы и полей — история, свайп убирает только то, что дал этот же пост.

import { postsText } from './reply.js';
import { askText } from './win.js';
import { stemRu } from './fresh.js';

let A = null;
export function initMapx(api) { A = api; }
const esc = (v) => A.esc(v);
const str = (v, n = 200) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, n) : '');
const arr = (v) => (Array.isArray(v) ? v : []);

export const LVL = { green: ['🟢', 'спокойно'], yellow: ['🟡', 'настороже'], red: ['🔴', 'опасно'] };
export const FIELDS = [['atmo', 'Атмосфера'], ['who', 'Кто бывает'], ['items', 'Вещи здесь'], ['mood', 'Настроение'], ['rel', 'Кто как относится'], ['thoughts', 'Мысли о месте'], ['power', 'Кто здесь главный'], ['law', 'Правила места']];
const WAY_ICON = { 'дверь': '🚪', 'лестница': '🪜', 'пожарная лестница': '🪜', 'коридор': '↔', 'переулок': '🌃', 'улица': '🛣', 'окно': '🪟', 'люк': '⭕', 'тайный ход': '🕳', 'лифт': '🛗', 'дорога': '🛣', 'двор': '🏘', 'мост': '🌉', 'тоннель': '🚇', 'крыша': '🏙' };
const wayIcon = (k) => WAY_ICON[String(k || '').toLowerCase()] || '➜';
const NOPE = /^(null|none|нет|неизвестно|не знаю|неясно|—|-|\?|n\/a)$/i;

function cfg() {
    const s = A.settings();
    if (!s.mapx || typeof s.mapx !== 'object') s.mapx = {};
    const c = s.mapx;
    if (c.on === undefined) c.on = true;
    if (c.review === undefined) c.review = false;
    if (!Number.isFinite(c.every)) c.every = 1;
    return c;
}
const on = () => !!A?.settings?.().enabled && cfg().on !== false;
function M() {
    const cm = A.chatMeta();
    if (!cm.mapx || typeof cm.mapx !== 'object') cm.mapx = {};
    const s = cm.mapx;
    if (!s.th || typeof s.th !== 'object') s.th = {};     // ключ места → [{ lvl, why, mes }] (последняя — текущая)
    if (!s.f || typeof s.f !== 'object') s.f = {};       // ключ места → [{ поля…, mes }] (сливаются по порядку)
    if (!Array.isArray(s.inbox)) s.inbox = [];          // «с просмотром»: [{ id, k, …, mes }]
    if (!Number.isFinite(s.seq)) s.seq = 0;
    return s;
}
const chatId = () => { try { return A.ctx().getCurrentChatId?.() || ''; } catch { return ''; } };

// ───────────── места: найти по имени ─────────────

/** Имя из поста → сырое имя известного места (по ключу, по последней части, по другому имени) или само имя. */
export function resolvePlace(name) {
    const n = str(name, 100);
    if (!n) return '';
    const known = A.knownLocations();
    const k = A.placeKey(n);
    if (known.has(k)) return known.get(k);
    const leaf = A.norm(A.locLeaf(n));
    for (const [, raw] of known) if (A.norm(A.locLeaf(raw)) === leaf) return raw;
    for (const [key, p] of Object.entries(A.settings().places || {})) if (arr(p.aliases).some(a => A.norm(a) === A.norm(n) || A.norm(a) === leaf)) return p.raw || p.name || key;
    return n;
}

/** Угроза места сейчас (последняя запись) или null. */
export function threatOf(loc) {
    if (!A?.hasChat?.()) return null;
    const key = A.placeKey(loc);
    const list = arr(M().th[key]);
    const last = list[list.length - 1];
    return last && LVL[last.lvl] ? last : null;   // «не знаю» (снято) — null, история остаётся
}
/** Поля места: все записи по порядку, позднее главнее; пустых нет. */
export function fieldsOf(loc) {
    const key = A.placeKey(loc);
    const out = {};
    for (const r of arr(M().f[key])) for (const [k] of FIELDS) if (r[k]) out[k] = String(r[k]).trim();
    for (const k of Object.keys(out)) if (!out[k]) delete out[k];   // ' ' — снято руками
    return out;
}
export function waysOf(loc) {
    const p = A.getPlace(loc);
    return arr(p?.ways);
}

// ───────────── Летописец ─────────────

const RULE = `
map — карта по этому посту (только то, что есть в тексте; неясно — null или [], не выдумывай):
place — где идёт сцена (имя места как в истории; неясно — null).
ways — проходы, которые в посте видны или ими пользуются: [{"from":"место","to":"место","kind":"дверь|лестница|коридор|переулок|улица|окно|люк|тайный ход|лифт|дорога|двор|мост|тоннель","note":"2–6 слов"}]. Нет — [].
threat — угроза в месте сцены, если пост её показал: {"lvl":"green|yellow|red","why":"3–8 слов"}; не показал — null.
f — что пост говорит о самом месте (только эти поля и только если сказано): {"atmo":"атмосфера","who":"кто обычно бывает","items":"заметные вещи","mood":"настроение места","rel":"кто как относится к месту","thoughts":"мысли героев о месте","power":"кто здесь главный — хозяин, банда, ведомство, чья территория","law":"правила места — что здесь можно и нельзя (оружие сдают, не шумят, после полуночи не наливают)"} — по 3–10 слов (law — до 16); не сказано — поле не пиши.`;

export function mapxChron(i) {
    if (!A?.hasChat?.() || !on()) return null;
    const every = Math.max(1, Number(cfg().every) || 1);
    if (every > 1 && Number.isFinite(i) && i % every) return null;
    const st = A.worldState();
    const here = st.scene?.location || '';
    const known = [...A.knownLocations().values()].slice(-40).map(r => A.locLeaf(r));
    const ways = here ? waysOf(here).slice(0, 8).map(w => `${w.kind} → ${A.placeName(w.to)}`) : [];
    const th = here ? threatOf(here) : null;
    return {
        key: '"map": {"place": null, "ways": [], "threat": null, "f": {}}', rule: RULE, tokens: 170,
        input: `Сцена была: ${here || 'неизвестно'}${th ? ` (угроза: ${LVL[th.lvl]?.[1] || th.lvl}${th.why ? ` — ${th.why}` : ''})` : ''}.${ways.length ? ` Уже известные проходы отсюда: ${ways.join('; ')}.` : ''} Известные места: ${known.join('; ') || 'нет'}.`,
    };
}

/** Всё, что дал пост i раньше (свайп, перепроверка), — убрать. */
function undoMes(i) {
    const s = M();
    for (const k of Object.keys(s.th)) { s.th[k] = arr(s.th[k]).filter(r => r.mes !== i); if (!s.th[k].length) delete s.th[k]; }
    for (const k of Object.keys(s.f)) { s.f[k] = arr(s.f[k]).filter(r => r.mes !== i); if (!s.f[k].length) delete s.f[k]; }
    s.inbox = s.inbox.filter(r => r.mes !== i);
    const cid = chatId();
    for (const p of Object.values(A.settings().places || {})) if (Array.isArray(p.ways)) p.ways = p.ways.filter(w => !(w.mes === i && w.chat === cid));
}

/** JSON Летописца → список изменений (чистая функция, проверяется тестами). */
export function mapChanges(m, here = '') {
    if (!m || typeof m !== 'object') return [];
    const at = str(m.place, 100) && !NOPE.test(str(m.place, 100)) ? str(m.place, 100) : here;
    const out = [];
    for (const w of arr(m.ways).slice(0, 5)) {
        const a = str(w?.from, 100) || at, b = str(w?.to, 100), kind = str(w?.kind, 24).toLowerCase() || 'проход';
        if (!a || !b || NOPE.test(b) || A.placeKey(a) === A.placeKey(b)) continue;
        out.push({ k: 'way', a, b, kind, note: str(w?.note, 60) });
    }
    const t = m.threat;
    if (t && typeof t === 'object' && LVL[t.lvl] && at) out.push({ k: 'th', a: at, lvl: t.lvl, why: str(t.why, 90) });
    if (m.f && typeof m.f === 'object' && at) {
        const f = {};
        for (const [k] of FIELDS) { const v = str(m.f[k], 140); if (v && !NOPE.test(v)) f[k] = v; }
        if (Object.keys(f).length) out.push({ k: 'f', a: at, f });
    }
    return out;
}

function addWay(fromRaw, toRaw, kind, note, i, cid) {
    const a = A.getPlace(fromRaw, true), b = A.getPlace(toRaw, true);
    if (!a || !b) return false;
    const ka = A.placeKey(fromRaw), kb = A.placeKey(toRaw);
    a.ways = arr(a.ways); b.ways = arr(b.ways);
    let ch = false;
    if (!a.ways.some(w => w.to === kb && w.kind === kind)) { a.ways.push({ to: kb, kind, note, mes: i, chat: cid }); ch = true; }
    if (!b.ways.some(w => w.to === ka && w.kind === kind)) { b.ways.push({ to: ka, kind, note, mes: i, chat: cid }); ch = true; }
    return ch;
}

function apply(x, i) {
    const s = M();
    if (x.k === 'way') return addWay(resolvePlace(x.a), resolvePlace(x.b), x.kind, x.note, i, chatId());
    const key = A.placeKey(resolvePlace(x.a));
    if (!key) return false;
    if (x.k === 'th') { const list = arr(s.th[key]); const last = list[list.length - 1]; if (last && last.lvl === x.lvl && last.why === x.why) return false; s.th[key] = [...list, { lvl: x.lvl, why: x.why, mes: i }]; return true; }
    if (x.k === 'f') { s.f[key] = [...arr(s.f[key]), { ...x.f, mes: i }]; return true; }
    return false;
}

export function mapxAfterPost(i, j) {
    if (!A?.hasChat?.() || !on()) return;
    undoMes(i);
    const list = mapChanges(j?.map, A.worldState()?.scene?.location || '');
    if (list.length) {
        if (cfg().review) { const s = M(); for (const x of list) s.inbox.push({ ...x, id: `m${++s.seq}`, mes: i }); }
        else for (const x of list) apply(x, i);
    }
    A.saveMeta();
    A.saveSettings();
}

/** Модели: угроза здесь и куда отсюда можно пройти — чтобы география сцены не плыла. */
export function mapxPrompt(type) {
    if (!A?.hasChat?.() || !on() || type === 'quiet') return '';
    const here = A.worldState()?.scene?.location || '';
    if (!here) return '';
    const out = [];
    const th = threatOf(here);
    if (th && th.lvl !== 'green') out.push(`[Место «${A.placeName(here)}»: ${LVL[th.lvl][1]}${th.why ? ` — ${th.why}` : ''}. Держи это в сцене, пока в тексте не станет иначе.]`);
    // 1.6 (по мотивам HUD): правила и власть места — модель держит их, пока сцена здесь
    const f = fieldsOf(here);
    if (f.power || f.law) out.push(`[Место «${A.placeName(here)}»:${f.power ? ` здесь главный — ${f.power}.` : ''}${f.law ? ` Правила места: ${f.law}.` : ''} Местные их соблюдают и следят за чужими; нарушить можно, но у этого будут последствия.]`);
    const ways = waysOf(here).slice(0, 5);
    if (ways.length) out.push(`[Отсюда: ${ways.map(w => `${w.kind}${w.note ? ` (${w.note})` : ''} → ${A.placeName(w.to)}`).join('; ')}.]`);
    return out.join('\n');
}

// ───────────── карточка места ─────────────

export function threatDot(loc) {
    const th = A?.hasChat?.() && on() ? threatOf(loc) : null;
    return th ? `<i class="lf-mx-dot ${th.lvl}" title="${esc(LVL[th.lvl][1])}${th.why ? `: ${esc(th.why)}` : ''}"></i>` : '';
}

/** Вещи, которые лежат в этом месте (из Horae: location вещи совпадает с местом). */
function itemsHere(loc) {
    const items = A.worldState()?.items || {};
    const key = A.placeKey(loc), leaf = A.norm(A.locLeaf(loc));
    const own = Object.entries(items).filter(([, it]) => { const l = String(it?.location || ''); if (!l) return false; const k = A.placeKey(l); return k === key || k.startsWith(`${key}·`) || A.norm(A.locLeaf(l)) === leaf; }).map(([n]) => n);
    // 0.86: вещи Дома в его комнате — тоже здесь
    let dom = [];
    try { dom = (A.domItemsAt?.(loc) || []).filter(n => !own.some(o => A.norm(o) === A.norm(n))).map(n => `🏠 ${n}`); } catch { /* */ }
    return [...own, ...dom].slice(0, 8);
}

export function mapxCardHtml(loc, { inline = false } = {}) {
    if (!A?.hasChat?.() || !on() || !loc) return '';
    const key = A.placeKey(loc);
    const p = A.getPlace(loc);
    const th = threatOf(loc);
    const f = fieldsOf(loc);
    const its = itemsHere(loc);
    const ways = waysOf(loc);
    const al = arr(p?.aliases);
    const rows = FIELDS.filter(([k]) => f[k] || (k === 'items' && its.length)).map(([k, l]) => `<div class="lf-mx-f"><span>${l}</span><b>${esc(k === 'items' ? [f.items, its.length ? its.join(', ') : ''].filter(Boolean).join(' · ') : f[k])}</b></div>`).join('');
    return `<div class="lf-mx" data-key="${esc(key)}">
        <div class="lf-mx-th">${th ? `<span class="lf-mx-lvl ${th.lvl}">${LVL[th.lvl][0]} ${esc(LVL[th.lvl][1])}${th.why ? ` — ${esc(th.why)}` : ''}</span>` : '<span class="lf-mx-lvl none">угроза: не знаю</span>'}
            <span class="lf-mx-set">${Object.entries(LVL).map(([k, [e]]) => `<button data-act="mx-th" data-key="${esc(key)}" data-v="${k}" title="${LVL[k][1]}">${e}</button>`).join('')}${th ? `<button data-act="mx-th" data-key="${esc(key)}" data-v="" title="не знаю">○</button>` : ''}</span></div>
        ${inline ? '' : rows || '<div class="lf-mx-none">О самом месте пока ничего не сказано — Летописец допишет, когда в тексте появится.</div>'}
        ${ways.length ? `<div class="lf-mx-ways">${ways.map(w => `<button class="lf-chip" data-act="place-menu" data-loc="${esc(A.settings().places[w.to]?.raw || A.settings().places[w.to]?.name || w.to)}" title="${esc(w.note || '')}">${wayIcon(w.kind)} ${esc(w.kind)} → ${esc(A.locLeaf(A.placeName(w.to)))}</button>`).join('')}</div>` : ''}
        ${al.length && !inline ? `<div class="lf-mx-al">Ещё зовут: ${al.map(a => `«${esc(a)}»`).join(', ')}</div>` : ''}
        ${inline ? '' : `<div class="lf-chips wrap"><button class="lf-chip" data-act="mx-upd" data-loc="${esc(loc)}">↻ обновить по тексту</button><button class="lf-chip" data-act="mx-law" data-loc="${esc(loc)}">⚖ правила и власть</button><button class="lf-chip" data-act="mx-ren" data-loc="${esc(loc)}">✎ название</button><button class="lf-chip" data-act="mx-al" data-loc="${esc(loc)}">+ другое имя</button><button class="lf-chip" data-act="mx-way" data-loc="${esc(loc)}">+ проход</button></div>`}
    </div>`;
}

// ───────────── архив мест и входящие ─────────────

const ui = { q: '' };

function lastVisit(loc) {
    try { const chs = A.chaptersAt(loc); const ch = chs[chs.length - 1]; return ch ? { n: chs.length, end: ch.end, date: ch.endDate || ch.date || '' } : null; } catch { return null; }
}

export function mapxArchiveHtml() {
    if (!A?.hasChat?.()) return '<div class="lf-empty small">Открой чат.</div>';
    const s = M();
    const c = cfg();
    const q = A.norm(ui.q);
    const known = [...A.knownLocations().entries()];
    const list = known.map(([key, raw]) => ({ key, raw, name: A.placeName(raw), p: A.settings().places[key], v: lastVisit(raw) }))
        .filter(x => !q || A.norm(`${x.name} ${arr(x.p?.aliases).join(' ')}`).includes(q))
        .sort((a, b) => (b.v?.end ?? -1) - (a.v?.end ?? -1) || a.name.localeCompare(b.name, 'ru'));
    const inbox = s.inbox.length ? `${A.sec('С карты — на просмотр', String(s.inbox.length))}<div class="lf-mx-inbox">${s.inbox.map(x => `<div class="lf-mx-in"><span>${x.k === 'way' ? `${wayIcon(x.kind)} ${esc(A.locLeaf(x.a))} — ${esc(x.kind)} → ${esc(A.locLeaf(x.b))}` : x.k === 'th' ? `${LVL[x.lvl][0]} ${esc(A.locLeaf(x.a))}: ${esc(x.why || LVL[x.lvl][1])}` : `📍 ${esc(A.locLeaf(x.a))}: ${esc(Object.entries(x.f).map(([k, v]) => `${(FIELDS.find(f => f[0] === k) || [k, k])[1].toLowerCase()} — ${v}`).join('; '))}`}<small>#${x.mes}</small></span><button class="lf-chip on" data-act="mx-ok" data-id="${esc(x.id)}">✓</button><button class="lf-chip" data-act="mx-no" data-id="${esc(x.id)}">✕</button></div>`).join('')}</div><div class="lf-chips wrap"><button class="lf-chip on" data-act="mx-ok-all">принять всё</button></div>` : '';
    return `${inbox}
    <input type="search" class="lf-mx-q" data-in="mx-q" value="${esc(ui.q)}" placeholder="Найти место или другое имя">
    <div class="lf-mx-arch">${list.map(x => `<div class="lf-mx-row"><button class="lf-mx-open" data-act="place-menu" data-loc="${esc(x.raw)}">${threatDot(x.raw) || '<i class="lf-mx-dot"></i>'}<span><b>${esc(x.name)}</b><small>${x.v ? `${x.v.n} ${A.plural(x.v.n, 'глава', 'главы', 'глав')} · последний раз #${x.v.end}${x.v.date ? ` · ${esc(x.v.date)}` : ''}` : 'ещё не бывали'}${arr(x.p?.ways).length ? ` · проходов ${x.p.ways.length}` : ''}</small></span></button>
        <button class="lf-chip" data-act="mx-ren" data-loc="${esc(x.raw)}" title="переименовать">✎</button><button class="lf-chip" data-act="mx-upd" data-loc="${esc(x.raw)}" title="вернуться и обновить по тексту">↻</button></div>`).join('') || '<div class="lf-empty small">Мест не нашлось.</div>'}</div>
    <div class="lf-chips wrap"><button class="lf-chip${c.review ? ' on' : ''}" data-act="mx-review">${c.review ? 'с просмотром' : 'сразу на карту'}</button>${[1, 2, 3, 5].map(n => `<button class="lf-chip${(Number(c.every) || 1) === n ? ' on' : ''}" data-act="mx-every" data-v="${n}">${n === 1 ? 'каждый ответ' : `раз в ${n}`}</button>`).join('')}<button class="lf-chip${c.on ? ' on' : ''}" data-act="mx-on">${c.on ? 'Летописец ведёт карту' : 'карта не ведётся'}</button></div>
    <div class="lf-hint">Летописец дописывает проходы, угрозу и поля места в своём же запросе. «С просмотром» — сначала сюда, потом на карту. ↻ — перечитать последние посты в этом месте и обновить. Неясно из текста — пусто, а не выдумано.</div>`;
}

export function mapxInput(el) {
    if (el?.dataset?.in !== 'mx-q') return false;
    ui.q = el.value;
    A.render();
    return true;
}

/** «Вернуться и обновить»: последние посты в этом месте → поля, угроза, проходы. */
async function refreshPlace(loc) {
    const chs = A.chaptersAt(loc);
    const ch = chs[chs.length - 1];
    if (!ch) throw new Error('в этом месте ещё не бывали — обновлять нечего');
    const chat = A.chatArr();
    const posts = [];
    for (let k = Math.max(ch.start, ch.end - 5); k <= ch.end; k++) { const m = chat[k]; if (m && !m.is_system) posts.push({ n: m.name, t: A.plainText(m.mes) }); }
    const j = await A.askJson([{ role: 'system', content: `Ты ведёшь карту ролевой истории. Место: «${A.placeName(loc)}». По постам ниже ответь только JSON вида {"map": {...}} по правилу:${RULE}` }, { role: 'user', content: postsText(posts, 45000) }], 700, { what: 'карта' });
    const list = mapChanges({ ...(j?.map || {}), place: loc }, loc);
    for (const x of list) apply(x, ch.end);
    A.saveMeta(); A.saveSettings();
    return list.length;
}

export async function mapxClick(act, el) {
    if (!act.startsWith('mx-')) return false;
    const s = M();
    const c = cfg();
    const loc = el.dataset.loc || '';
    const done = () => { A.saveMeta(); A.saveSettings(); A.render(); return true; };
    switch (act) {
        case 'mx-th': {
            const key = el.dataset.key, v = el.dataset.v;
            // руками: mes -1 — свайп поста такую отметку не снимет
            s.th[key] = [...arr(s.th[key]), v ? { lvl: v, why: 'отметила сама', mes: -1, by: 'me' } : { lvl: '', why: '', mes: -1, by: 'me', cleared: true }];
            return done();
        }
        case 'mx-upd': {
            const n = await A.withBusy(el, () => refreshPlace(loc), 'Перечитываю…');
            if (n != null) A.toast('success', n ? `Обновила: ${n}` : 'Нового о месте в тексте нет', '📍 Карта', { timeOut: 2000 });
            return done();
        }
        case 'mx-ren': {
            const p = A.getPlace(loc, true);
            const v = await askText('Название места', p?.name || A.placeName(loc));
            if (!v || !p) return true;
            if (p.name && p.name !== v) p.aliases = [...new Set([...arr(p.aliases), A.locLeaf(p.name)])];   // старое имя — в другие имена: упоминания не теряются
            p.name = v.trim().slice(0, 80);
            return done();
        }
        case 'mx-law': {
            const f = fieldsOf(loc);
            A.openSheet(`⚖ ${esc(A.placeName(loc))}`, `<div class="lf-field"><label>Кто здесь главный <small>(хозяин, банда, ведомство, чья территория)</small></label><input type="text" data-in="mx-power" value="${esc(f.power || '')}" placeholder="бар держит Кобик, его люди у двери"></div>
                <div class="lf-field"><label>Правила места <small>(что здесь можно и нельзя)</small></label><textarea rows="3" data-in="mx-lawt" placeholder="оружие сдают на входе; копов не зовут; долги отдают до пятницы">${esc(f.law || '')}</textarea></div>
                <div class="lf-hint">Модель держит это, пока сцена здесь. Пусто — снять. Летописец тоже дописывает, когда пост говорит о правилах.</div>
                <button class="lf-btn primary full" data-act="mx-law-save" data-loc="${esc(loc)}">${A.icon('check')} Сохранить</button>`);
            return true;
        }
        case 'mx-law-save': {
            // руками: mes -1 — свайп поста такую запись не снимет; ' ' — снято
            const box = el.closest('.lf-sheet') || document;
            const pw = box.querySelector('[data-in="mx-power"]')?.value?.trim() || '';
            const lw = box.querySelector('[data-in="mx-lawt"]')?.value?.trim() || '';
            s.f[A.placeKey(loc)] = [...arr(s.f[A.placeKey(loc)]), { power: pw.slice(0, 120) || ' ', law: lw.slice(0, 240) || ' ', mes: -1 }];
            A.closeSheet?.();
            return done();
        }
        case 'mx-al': {
            const p = A.getPlace(loc, true);
            const v = await askText('Другое имя места', '');
            if (!v || !p) return true;
            p.aliases = [...new Set([...arr(p.aliases), v.trim().slice(0, 60)])];
            return done();
        }
        case 'mx-way': {
            const to = await askText('Куда ведёт проход (место)', '');
            if (!to) return true;
            const kind = (await askText('Какой проход: дверь, лестница, переулок…', 'дверь')) || 'проход';
            addWay(resolvePlace(loc), resolvePlace(to), kind.trim().toLowerCase().slice(0, 24), '', -1, chatId());
            return done();
        }
        case 'mx-ok': { const k = s.inbox.findIndex(x => x.id === el.dataset.id); if (k >= 0) { apply(s.inbox[k], s.inbox[k].mes); s.inbox.splice(k, 1); } return done(); }
        case 'mx-no': { s.inbox = s.inbox.filter(x => x.id !== el.dataset.id); return done(); }
        case 'mx-ok-all': { for (const x of s.inbox) apply(x, x.mes); s.inbox = []; return done(); }
        case 'mx-review': c.review = !c.review; return done();
        case 'mx-every': c.every = Number(el.dataset.v) || 1; return done();
        case 'mx-on': c.on = !c.on; return done();
        case 'mx-arch': A.openSheet('🗂 Архив мест', mapxArchiveHtml()); return true;
    }
    return false;
}

// ───────────── упоминания: места в посте (для полоски «На полях») ─────────────

const memo = new WeakMap();
/** Места, которые звучат в посте: по названию (последняя часть) и другим именам. → [{ key, name }] */
export function placeHits(m) {
    if (!A?.hasChat?.() || !on() || !m) return [];
    const h = A.hash(String(m.mes || ''));
    const old = memo.get(m);
    if (old && old.h === h) return old.list;
    // по основам слов: «в берлогу» находит «Берлога», «в квартиру Баки» — «Квартира Баки»
    const stems = (x) => (A.norm(x).match(/[a-zа-я0-9-]+/g) || []).map(stemRu).join(' ');
    const t = ` ${stems(A.plainText(m.mes))} `;
    const out = [];
    for (const [key, raw] of A.knownLocations()) {
        if (key.includes('·')) continue;   // комнаты — нет, только сами места
        const p = A.settings().places[key];
        const names = [A.locLeaf(p?.name || raw), ...arr(p?.aliases)].filter(x => A.norm(x).length >= 4).map(stems).filter(Boolean);
        if (names.some(n => t.includes(` ${n} `))) out.push({ key, raw, name: p?.name || raw });
        if (out.length >= 4) break;
    }
    memo.set(m, { h, list: out });
    return out;
}

/** Короткая справка о месте для полоски под постом. */
export function placePop(key) {
    const p = A.settings().places[key];
    const raw = p?.raw || p?.name || key;
    const th = threatOf(raw);
    const f = fieldsOf(raw);
    const desc = A.placeDesc?.(raw) || '';
    const line = [th ? `${LVL[th.lvl][0]} ${LVL[th.lvl][1]}${th.why ? ` — ${th.why}` : ''}` : '', f.atmo, A.cut(desc, 180)].filter(Boolean).join(' · ');
    return { title: A.placeName(raw), line: line || 'Пока ничего не известно.', raw };
}
