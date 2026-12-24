// Пристройка 1.6 — вторая волна по мотивам TavernOS HUD (alewwi, HUD 23.90.75, 14.12.2026). Её выбор 15.12:
// «Возьми все от 1 до 71». Идеи из описаний HUD, код свой (NOTICE-HUD.md). Стыки с ядром — здесь, как в annex.js,
// wing.js и iw.js, чтобы index.js почти не менялся: клики, плашки под постом, Летописец, заметки модели, «Психика»,
// колокольчик, ⭐ и выключатели в Мир → ⚙.

import { initTrust2, trustGate, trustCold, trust2AfterPost, trust2Prompt, trust2Html, trust2Inbox, trust2CfgHtml, trust2Click } from './trust2.js';
import { initMask, maskChron, maskAfterPost, maskPrompt, paintMask, maskClick, maskRecs, maskInbox, maskCfgHtml } from './mask.js';
import { initTurn, turnChron, turnAfterPost, paintTurn, turnClick, turnRecs, turnSceneHtml } from './turn.js';
import { initClosed, closedPrompt, closedSceneHtml, closedClick, closedAfterPost, closedCfgHtml } from './closed.js';
import { initLoreWrite, loreWrite, loreClick, lorePill, lorePillAct } from './lorewrite.js';
import { initStar, starHead, paintStarBar } from './star.js';
import { initInbox, inboxAdd, inboxCore, inboxHead, inboxClick } from './inbox.js';
import { initFigure, figureHtml } from './figure.js';
import { initBorn, bornChron, bornAfterPost, paintBorn, bornPrompt, bornHtml, bornClick, bornInbox, bornCalEvents } from './born.js';
import { initBodyx, bodyxCfgHtml } from './bodyx.js';
import { lightPrompt } from './weather.js';
import { cueSet } from './cue.js';
import { moodNow } from './mood.js';
import { openBooks } from './books.js';

const KEYS = ['trust2', 'mask', 'turn', 'closed', 'star', 'inbox', 'figure', 'born', 'bodyx', 'lorewrite'];
const later = [];   // модули следующих частей волны 1.6 — регистрируются тем же путём (hud2Add)

/**
 * host — как у annex/wing/iw: hubMods, mindParts, addRecs, names, hudKeys, register; в api — painters, chatClicks,
 * renderHooks (после отрисовки хаба), pills (плашка выделения), relHooks (ворота доверия), relSeries, dirKey, pairKey.
 */
export function initHud2(api, host) {
    for (const k of KEYS) if (!host.hudKeys.includes(k)) host.hudKeys.push(k);
    const A = { ...api, cueSet: (o) => cueSet(o), moodNow: () => moodNow(), loreWrite: (seed) => loreWrite(seed), openBooks: (o) => openBooks(o) };
    initTrust2(A, { relSeries: api.relSeries, dirKey: api.dirKey, pairKey: api.pairKey });
    initMask(A); initTurn(A); initClosed(A); initLoreWrite(A); initStar(A); initInbox(A); initFigure(A); initBorn(A); initBodyx(A);
    // доверие: ступени, темп, режим чата и холодный старт — внутри сложения шкал (relationsState / relSeries)
    if (api.relHooks) { api.relHooks.gate = (o) => trustGate(o); api.relHooks.cold = (a, b, i) => trustCold(a, b, i); }
    host.hubMods.push(
        { pre: 't2-', click: trust2Click, label: 'Доверие' }, { pre: 'mask-', click: maskClick, label: 'Маска' }, { pre: 'turn-', click: turnClick, label: 'Поворот' },
        { pre: 'cls-', click: closedClick, label: 'Закрытая сцена' }, { pre: 'lwr-', click: loreClick, label: 'В лорбук' }, { pre: 'inb-', click: inboxClick, label: 'Колокольчик' },
        { pre: 'born-', click: bornClick, label: 'Возраст' },
    );
    api.painters?.push((el, id) => paintMask(el, id), (el, id) => paintTurn(el, id), (el, id) => paintBorn(el, id));
    api.chatClicks?.push((act, el) => maskClick(act, el), (act, el) => turnClick(act, el), (act, el) => bornClick(act, el), (act, el) => loreClick(act, el));
    // Психика: силуэт сверху, потом возраст и знак, ступени доверия к ней
    host.mindParts.unshift((who) => figureHtml(who));
    host.mindParts.push((who) => bornHtml(who), (who) => trust2Html(who));
    host.addRecs(maskRecs, turnRecs);
    api.pills?.push({ extra: (sel) => lorePill(sel), act: (id, sel) => lorePillAct(id, sel) });
    api.renderHooks?.push((app) => { starHead(app); inboxHead(app); });
    inboxAdd(() => inboxCore()); inboxAdd(() => trust2Inbox()); inboxAdd(() => maskInbox()); inboxAdd(() => bornInbox());
    Object.assign(host.names, { 'life-trust2': 'доверие: ступени и темп', 'life-mask': 'маска', 'life-turn': 'поворот', 'life-closed': 'закрытая сцена', 'life-born': 'возраст', 'life-light': 'свет по сезону' });
    const reg = (m) => host.register(m);
    reg({ id: 'life-trust2', prompt: (type) => trust2Prompt(type), afterPost: (i, j) => trust2AfterPost(i, j) });
    reg({ id: 'life-mask', prompt: (type) => maskPrompt(type), chron: (i) => maskChron(i), afterPost: (i, j) => maskAfterPost(i, j) });
    reg({ id: 'life-turn', chron: () => turnChron(), afterPost: (i, j) => turnAfterPost(i, j), sceneHtml: () => turnSceneHtml() });
    reg({ id: 'life-closed', prompt: (type) => closedPrompt(type), afterPost: () => closedAfterPost(), sceneHtml: () => closedSceneHtml() });
    reg({ id: 'life-born', prompt: (type) => bornPrompt(type), chron: () => bornChron(), afterPost: (i, j) => bornAfterPost(i, j), calEvents: (from, to) => bornCalEvents(from, to) });
    reg({ id: 'life-light', prompt: (type) => lightPrompt(type) });
    try { setTimeout(() => paintStarBar(), 1500); } catch { /* тесты */ }
    for (const f of later) { try { f(A, host, api); } catch (e) { console.warn('[Life] 1.6', e); } }
    return A;
}

/** Следующие модули волны 1.6 подключаются сюда же: f(A, host, api). */
export function hud2Add(f) { if (typeof f === 'function') later.push(f); }

/** Мир → ⚙: выключатели волны. */
export function hud2CfgHtml(s, sw) {
    for (const k of KEYS) { if (!s[k] || typeof s[k] !== 'object') s[k] = {}; if (s[k].on === undefined) s[k].on = true; }
    const rows = [
        `<div class="lf-set-h">1.6 · по мотивам HUD</div>`,
        trust2CfgHtml(s, sw),
        maskCfgHtml(s, sw),
        sw('on', '⤴ ПОВОРОТ: Летописец замечает настоящий поворот сюжета — карточка под постом, пути «в ответ»', s.turn, 'turn.on'),
        closedCfgHtml(s, sw),
        sw('on', '⭐ Подсказка с любой плашки: тап — модели в следующий ответ, до трёх в очереди над вводом', s.star, 'star.on'),
        sw('on', '🔔 Колокольчик: что ждёт твоего решения — приглашения, ступени, кубики, возраст', s.inbox, 'inbox.on'),
        sw('on', '🧍 Силуэт в «Психике»: что надето, следы, раны, протез, срок', s.figure, 'figure.on'),
        sw('on', '🎂 Возраст по дате рождения и знак зодиака; ⚠ под постом, если возраст не сходится', s.born, 'born.on'),
        sw('feed', '🎂 Возраст — модели (раз в 8 постов и перед днём рождения)', s.born, 'born.feed'),
        sw('cal', '🎂 Дни рождения людей чата — в Календаре и в Праздниках', s.born, 'born.cal'),
        bodyxCfgHtml(s, sw),
    ];
    if (!s.wx || typeof s.wx !== 'object') s.wx = {};
    if (s.wx.season === undefined) s.wx.season = true;
    rows.push(sw('season', '🌅 Свет по сезону: зимой темнеет рано — небо и заметка модели у заката и рассвета', s.wx, 'wx.season'));
    return rows.filter(Boolean).join('\n');
}
