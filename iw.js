// Пристройка 1.1 — по мотивам «Внутреннего мира» (sloppyvrush/SillyTavern-InnerWorld). Её выбор 09.12: «1, 3-5 го» —
// ачивки как в Steam (ach.js), мемы по сцене (memes.js), мечта всей жизни с этапами (dream.js); первое впечатление
// и «откуда слышал» — в «Знакомствах» (meet.js: «лично / только слышал» там уже было). Монеты и лавку не брали.
// Устройство взято из описания и разбора расширения, код написан заново на устройстве Life: Летописец после поста,
// записи при посте, «Что записал пост», мост. Стыки с ядром — здесь, как в annex.js и wing.js, чтобы index.js почти
// не менялся: клики, плашки под постом, Летописец, заметка модели, «Психика», выключатели в Мир → ⚙.

import { initAch, achChron, achAfterPost, paintAch, achClick, achHtml, achRecs, achCount } from './ach.js';
import { initMemes, memeChron, memeAfterPost, paintMeme, memeClick, memesHtml, memeRecs, memeCount } from './memes.js';
import { initDream, dreamPrompt, dreamChron, dreamAfterPost, dreamHtml, dreamClick, dreamRecs } from './dream.js';

const KEYS = ['ach', 'memes', 'dream'];

/** host — то же, что ядро отдаёт пристройке (annex.js): hubMods, mindParts, addRecs, names, hudKeys, register; в api — painters, chatClicks. */
export function initIw(api, host) {
    for (const k of KEYS) if (!host.hudKeys.includes(k)) host.hudKeys.push(k);
    initAch(api); initMemes(api); initDream(api);
    host.hubMods.push({ pre: 'ach-', click: achClick, label: 'Ачивки' }, { pre: 'mem-', click: memeClick, label: 'Мемы' }, { pre: 'drm-', click: dreamClick, label: 'Мечта' });
    api.painters?.push((el, id) => paintAch(el, id), (el, id) => paintMeme(el, id));
    api.chatClicks?.push((act, el) => achClick(act, el), (act, el) => memeClick(act, el));
    host.mindParts.push((who) => dreamHtml(who));
    host.addRecs(achRecs, memeRecs, dreamRecs);
    Object.assign(host.names, { 'life-dream': 'мечта всей жизни' });
    const reg = (m) => host.register(m);
    // ачивки и мемы модели не уходят: только Летописец и вид
    reg({ id: 'life-ach', chron: () => achChron(), afterPost: (i, j, m) => achAfterPost(i, j, m) });
    reg({ id: 'life-memes', chron: (i) => memeChron(i), afterPost: (i, j, m) => memeAfterPost(i, j, m) });
    reg({ id: 'life-dream', prompt: (type) => dreamPrompt(type), chron: () => dreamChron(), afterPost: (i, j, m) => dreamAfterPost(i, j, m) });
    // соседям (Фойе, Арт): сколько на полке
    globalThis.LifeFun = { ach: () => achCount(), memes: () => memeCount() };
}

/** История → Витрина: экраны «Мира» ach и memes (null — не наш экран). */
export function iwWorld(tab) {
    if (tab === 'ach') return achHtml();
    if (tab === 'memes') return memesHtml();
    return null;
}

/** Мир → ⚙: выключатели. sw — тот же построитель, что у остальных строк. */
export function iwCfgHtml(s, sw) {
    for (const k of KEYS) { if (!s[k] || typeof s[k] !== 'object') s[k] = {}; if (s[k].on === undefined) s[k].on = true; }
    if (!s.meet || typeof s.meet !== 'object') s.meet = {};
    if (s.meet.imp === undefined) s.meet.imp = true;
    if (s.dream.feed === undefined) s.dream.feed = true;
    if (s.dream.auto === undefined) s.dream.auto = true;
    return `${sw('on', 'Ачивки: сами по ходу истории, как в Steam (модель их не видит)', s.ach, 'ach.on')}
        ${sw('on', 'Мемы по сцене: раз в несколько ответов (модель их не видит)', s.memes, 'memes.on')}
        ${sw('on', 'Мечта всей жизни у героев: этапы, смена после потрясений', s.dream, 'dream.on')}
        ${sw('feed', 'Мечта — модели тихим фоном (раз в три твоих хода)', s.dream, 'dream.feed')}
        ${sw('auto', 'Мечты собрать самой — один раз на чат', s.dream, 'dream.auto')}
        ${sw('imp', 'Знакомства: первое впечатление при встрече', s.meet, 'meet.imp')}`;
}
