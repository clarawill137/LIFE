// Дом ↔ карта Life (0.86). «Дом» (расширение dom-) отвечает за то, что внутри дома, Life — за мир вокруг.
// Дом эпохи Life берёт у Дома: место из истории, похожее на дом Дома (с его комнатами внутри), иначе — имя дома из Дома;
// ручной выбор в «Жизнь → Дом» по-прежнему главнее. Комнаты Дома становятся местами Life под домом — на них работают
// «Кто где», «Отправиться», проходы и угроза; картинка у комнаты одна, её хранит Дом; двери и лестницы между этажами —
// готовые проходы. Чип «Дом» на карте и «Внутри» у дома открывают Дом, «В Доме» — его комнату; из Дома — «На карте Life».
// Мизансцена Life ставит людей в домике Дома (stage.js → stagePos). Разрез Life остаётся для остальных зданий.
// Без Дома (или с выключенной связью в настройках) всё как было: свой разрез и свой дом по эпохам.

import { inEra } from './scope.js';

let A = null;
export function initDomlink(api) { A = api; }

const esc = (v) => A.esc(v);
const Dom = () => { const d = globalThis.Dom; return d && typeof d.home === 'function' && typeof d.open === 'function' ? d : null; };

function cfg() {
    const s = A.settings();
    if (!s.domlink || typeof s.domlink !== 'object') s.domlink = {};
    const c = s.domlink;
    if (c.on === undefined) c.on = true;
    if (!c.ways || typeof c.ways !== 'object') c.ways = {};   // проходы из этажей Дома: кладутся один раз на раскладку
    return c;
}
export function domOn() {
    try { return !!A && !!A.hasChat?.() && cfg().on !== false && !!Dom(); } catch { return false; }
}
/** Дом этой эпохи от Дома: { id, name, place, re, site, floors, rooms } или null. */
export function domHome() {
    if (!domOn()) return null;
    try { return Dom().home() || null; } catch (e) { console.warn('[Life] Дом: дом эпохи', e); return null; }
}

// ───────────── какое место на карте — дом ─────────────

let pickMemo = { sig: '', v: '' };
/** Место Life для дома эпохи (когда в Life дом не выбран руками). guess — что Life угадал бы сам. '' — Дома нет. */
export function domPickHome(guess = '') {
    const h = domHome();
    if (!h) return '';
    const known = A.knownLocations();
    const sig = `${h.id}|${h.site?.id || ''}|${guess}|${known.size}`;
    if (pickMemo.sig === sig) return pickMemo.v;
    const want = new Set([A.norm(h.place), A.norm(h.name)]);
    const gk = guess ? A.placeKey(A.locTop(guess)) : '';
    const places = A.settings().places || {};
    let best = '', score = 0;
    for (const [k, raw] of known) {
        if (k.includes('·')) continue;
        if (places[k] && !inEra(places[k])) continue;   // дом другой эпохи — не этот
        const n = A.norm(A.locLeaf(raw));
        let sc = 0;
        if (want.has(n)) sc += 6;
        if (k === gk) sc += 3;
        if (h.re?.test(raw)) sc += 2;
        let hit = 0;
        for (const [kk, rr] of known) if (kk.startsWith(`${k}·`) && kk.split('·').length === 2 && h.rooms.some(r => !r.self && r.re?.test(A.locLeaf(rr)))) hit++;
        sc += Math.min(8, hit * 2);
        if (!hit && sc < 6 && h.rooms.some(r => !r.self && r.re?.test(n))) sc = 0;   // голая «Кухня» — комната, не дом
        if (sc > score) { score = sc; best = raw; }
    }
    const v = score >= 4 ? A.locTop(best) : (h.place || h.name || '');
    pickMemo = { sig, v };
    return v;
}

/** Дом эпохи на карте Life: { key, raw, h } или null (Дома нет или связь выключена). */
export function domAnchor() {
    const h = domHome();
    if (!h) return null;
    let raw = '';
    try { raw = A.locTop(A.homeLoc() || ''); } catch { /* */ }
    if (!raw) raw = h.place || h.name;
    const key = A.placeKey(raw);
    return key ? { key, raw, h } : null;
}

// ───────────── комнаты Дома → места Life ─────────────

const ICO = { cup: 'utensils', sofa: 'sofa', bed: 'bed', baby: 'baby', dumbbell: 'dumbbell', flask: 'flask', leaf: 'tree', store: 'building', car: 'car', home: 'home', tent: 'home', box: 'box', star: 'star' };
let syncSig = '';
let lastMap = null;

/** Комнаты Дома — места Life под домом (с пометкой dom); картинка у комнаты одна (у Дома); проходы между этажами.
 *  → { id комнаты Дома: ключ места Life } или null. */
export function domSync(force = false) {
    const a = domAnchor();
    if (!a) { lastMap = null; return null; }
    const s = A.settings();
    if (!s.places || typeof s.places !== 'object') s.places = {};
    const known = A.knownLocations();
    let chat = '';
    try { chat = A.ctx().getCurrentChatId?.() || ''; } catch { /* */ }
    const sig = `${chat}|${a.key}|${a.h.id}|${a.h.site?.id || ''}|${a.h.rooms.map(r => r.id).join(',')}|${known.size}|${Object.keys(s.places).length}`;
    if (!force && sig === syncSig && lastMap) return lastMap;
    let ch = false;
    const home = A.getPlace(a.raw, true);
    if (!home) return null;
    if (home.dom?.home !== a.h.id || home.dom?.room) { home.dom = { home: a.h.id, site: a.h.site?.id || '' }; ch = true; }
    if (!home.icon || home.icon === 'pin') { home.icon = a.h.site?.id === 'ship' ? 'star' : 'home'; ch = true; }
    const kids = [...known].filter(([k]) => k.startsWith(`${a.key}·`) && k.split('·').length === 2);
    const used = new Set();
    const map = {};
    const d = Dom();
    for (const r of a.h.rooms) {
        if (r.self) { map[r.id] = a.key; continue; }
        let key = '', raw = '';
        const bound = Object.entries(s.places).find(([k, p]) => p?.dom?.room === r.id && p.dom.home === a.h.id && k.startsWith(`${a.key}·`) && !used.has(k));
        if (bound) { key = bound[0]; raw = bound[1].raw || bound[1].name || key; }
        if (!key) { const hit = kids.find(([k, rr]) => !used.has(k) && r.re?.test(A.locLeaf(rr))); if (hit) [key, raw] = hit; }
        if (!key) { raw = `${a.raw} · ${r.name}`; key = A.placeKey(raw); }
        const p = A.getPlace(raw, true);
        if (!p) continue;
        used.add(key);
        map[r.id] = key;
        if (p.dom?.room !== r.id || p.dom?.home !== a.h.id) { p.dom = { home: a.h.id, room: r.id }; ch = true; }
        if ((!p.icon || p.icon === 'pin') && ICO[r.ico]) { p.icon = ICO[r.ico]; ch = true; }
        // картинка одна: у Дома нет, а Life уже рисовал — отдать Дому (своя у Life остаётся, просто не нужна)
        try { const own = p.imgNow?.src || p.img; if (own && d && !d.roomImg(r.id)) d.setRoomImg(r.id, own); } catch (e) { console.warn('[Life] Дом: картинка комнаты', e); }
    }
    try { if (seedWays(a, map)) ch = true; } catch (e) { console.warn('[Life] Дом: проходы', e); }
    if (ch) A.saveSettings();
    syncSig = sig;
    lastMap = map;
    return map;
}

/** Двери внутри этажа (к гостиной или первой комнате), лестницы между этажами, двор, окно — один раз на раскладку. */
function seedWays(a, map) {
    const c = cfg();
    const id = `${a.h.id}:${a.h.site?.id || ''}`;
    const sig = `${a.key}@${a.h.floors.map(f => f.rooms.join(',')).join('/')}`;
    if (c.ways[id] === sig) return false;
    const places = A.settings().places;
    const room = (rid) => a.h.rooms.find(r => r.id === rid) || null;
    const hubOf = (f) => { const rs = f.rooms.map(room).filter(r => r && !r.self); return rs.find(r => r.ico === 'sofa' || /гостин|коридор|прихож|холл|^комнат/i.test(r.name)) || rs[0] || null; };
    const add = (ra, rb, kind) => {
        const ka = ra ? map[ra.id] : '', kb = rb ? map[rb.id] : '';
        if (!ka || !kb || ka === kb || !places[ka] || !places[kb]) return;
        const pa = places[ka], pb = places[kb];
        pa.ways = Array.isArray(pa.ways) ? pa.ways : [];
        pb.ways = Array.isArray(pb.ways) ? pb.ways : [];
        if (!pa.ways.some(w => w.to === kb)) pa.ways.push({ to: kb, kind, note: 'Дом', mes: -1, chat: '', by: 'dom' });
        if (!pb.ways.some(w => w.to === ka)) pb.ways.push({ to: ka, kind, note: 'Дом', mes: -1, chat: '', by: 'dom' });
    };
    const ship = a.h.site?.id === 'ship';
    const fl = a.h.floors;
    for (const f of fl) {
        const hb = hubOf(f);
        const kind = ship ? 'коридор' : f.ico === 'leaf' && !f.n ? 'двор' : 'дверь';
        for (const rid of f.rooms) { const r = room(rid); if (r && hb && r !== hb && !r.self) add(hb, r, kind); }
    }
    for (let i = 0; i + 1 < fl.length; i++) {
        const up = fl[i], dn = fl[i + 1];
        const names = `${up.name} ${dn.name}`;
        const kind = /окн|снаружи/i.test(names) ? 'окно' : /двор|гараж/i.test(names) || dn.ico === 'car' ? 'двор' : (up.n || dn.n || up.id === 'roof') ? 'лестница' : 'рядом';
        add(hubOf(up), hubOf(dn), kind);
    }
    c.ways[id] = sig;
    return true;
}

// ───────────── для карты, «Осмотреть» и Дома ─────────────

/** Комната Дома для места Life: id или '' (только под домом этой эпохи). */
export function domRoomOf(key) {
    if (!key || !domOn()) return '';
    const map = domSync() || {};
    for (const [id, k] of Object.entries(map)) if (k === key) return id;
    return '';
}
export function isDomHome(key) { const a = key && domOn() ? domAnchor() : null; return !!a && a.key === key; }

/** Картинка комнаты Дома для места Life (одна на двоих) или ''. */
export function domImg(key) {
    const rid = domRoomOf(key);
    if (!rid) return '';
    try { return Dom().roomImg(rid) || ''; } catch { return ''; }
}
/** Life нарисовал комнату («Осмотреть») — картинка уходит в Дом, чтобы она была одна. */
export async function domSetImg(key, src) {
    const rid = domRoomOf(key);
    if (!rid || !src) return false;
    try { return await Dom().setRoomImg(rid, src); } catch (e) { console.warn('[Life] Дом: картинка комнаты', e); return false; }
}
/** Вещи Дома в этом месте (для «Вещи здесь» на карте): имена. */
export function domItemsAt(loc) {
    const rid = domRoomOf(A.placeKey(loc));
    if (!rid) return [];
    try { return (Dom().items(rid) || []).map(x => x.name).filter(Boolean); } catch { return []; }
}
/** Место Horae — про дом эпохи? (для Дома: вещи из истории в его комнатах). null — связи нет, пусть Дом решает сам. */
export function domInHome(loc) {
    const a = domOn() ? domAnchor() : null;
    if (!a) return null;
    const k = A.placeKey(loc);
    if (!k) return false;
    if (k === a.key || k.startsWith(`${a.key}·`)) return true;
    const ps = A.locParts(loc);
    return ps.length === 1 && a.h.rooms.some(r => !r.self && r.re?.test(ps[0]));   // голая «Кухня» — у них дома
}

/** Кнопка на карточке места: у дома — «Внутри» (Дом), у комнаты Дома — «В Доме». '' — место не из Дома. */
export function domPlaceBtn(key) {
    if (!domOn()) return '';
    if (isDomHome(key)) return `<button class="lf-link" data-act="dom-open" data-room="">${A.icon('door')} Внутри</button>`;
    const rid = domRoomOf(key);
    return rid ? `<button class="lf-link" data-act="dom-open" data-room="${esc(rid)}">${A.icon('home')} В Доме</button>` : '';
}

/** «Осмотреть» комнату Дома: что там стоит у Дома (вещи с картинками) и путь в Дом. */
export function domRoomHtml(key) {
    const rid = domRoomOf(key);
    if (!rid) return '';
    let list = [];
    try { list = Dom().items(rid) || []; } catch (e) { console.warn('[Life] Дом: вещи', e); }
    return `${A.sec('В Доме', list.length ? `${list.length} ${A.plural(list.length, 'вещь', 'вещи', 'вещей')}` : 'вещей пока нет')}
    ${list.length ? `<div class="lf-dom-things">${list.slice(0, 12).map(x => `<button class="lf-dom-thing" data-act="dom-open" data-room="${esc(rid)}">${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy">` : `<span>${A.icon('box')}</span>`}<b>${esc(A.cut(x.name, 28))}</b><small>${esc([x.kindName, x.spot].filter(Boolean).join(' · '))}</small></button>`).join('')}</div>` : ''}
    <div class="lf-actions"><button class="lf-btn" data-act="dom-open" data-room="${esc(rid)}">${A.icon('home')} Открыть в Доме</button></div>`;
}

/** Из Дома («На карте Life»): комната — её «Осмотреть», без комнаты — дом на карте в разрезе. */
export function domMapOpen(room = '') {
    const a = domOn() ? domAnchor() : null;
    const ui = A.ui;
    ui.atlas = false; ui.editPins = false; ui.sel = '';
    if (a) {
        const map = domSync() || {};
        const key = room ? map[room] : '';
        if (key && key !== a.key) ui.room = key;
        else { ui.room = ''; ui.mapStack = [a.key]; ui.dhModes = { ...(ui.dhModes || {}), [a.key]: 'cut' }; }
    }
    A.openHub('map');
}

export function domClick(act, el) {
    if (act !== 'dom-open') return false;
    const d = Dom();
    if (!d) { A.toast('info', 'Дом не найден — поставь расширение «Дом» (dom-)'); return true; }
    try { domSync(); d.open(el.dataset.room || null); } catch (e) { console.warn('[Life] Дом', e); A.toast('warning', String(e?.message || e)); }
    return true;
}
