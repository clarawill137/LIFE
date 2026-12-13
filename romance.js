// 💗 Романтика (1.5.0, 12.12.2026). Её просьба: «Как пульт близости и будуар, нужно такое же для романтики».
// Устроено как «🔥 Близость» (lust.js + dice.js): лист «💗 Пульт романтики» в основном Пульте —
//  • Пульт романтики: чипы-команды. «Сейчас» уходит в один ответ («сказать главное вслух», «пригласить танцевать»);
//    «держать» — кто делает шаг, где, темп, слова, акценты — висит, пока не снимешь, и гаснет сам с новой главой.
//  • 🎲 Кубик романтики: когда не хочется решать самой — случайный расклад: кто делает шаг, что, где, настроение,
//    помеха, чем кончится; «в следующий ответ» отдаёт его модели один раз.
//  • Сердца в сцене: пока сцена на чувствах, Летописец ведёт, кто насколько раскрылся (0–100), как это видно, что
//    у него внутри и не сказано, чего хочется прямо сейчас, где они друг от друга и что повисло несказанным. Модель
//    продолжает оттуда — без прыжка к признанию за одну фразу и без телепорта в объятия; молчание у него не пустое.
// Профили (как он ухаживает, карточки, ступени, «никогда») — в Будуаре, крыло 💗; его чипы — здесь же, под пультом.

let A = null;
export function initRomance(api) { A = api; }
const esc = (v) => A.esc(v);
const SRC = 'Романтика';

const NOW = ['он сам делает первый шаг', 'сказать главное вслух — коротко и по-настоящему', 'поцелуй — без продолжения', 'взять за руку', 'обнять и не отпускать', 'конкретный комплимент — его словами', 'пригласить потанцевать', 'позвать на свидание', 'маленький сюрприз', 'неловкая пауза — и кто-то её ломает', 'рассмешить её', 'долгий взгляд — и попасться', 'остановиться в шаге — не сейчас', 'кто-то мешает: звонок, стук, кошка', 'закончить на тёплом — и тишина'];
const LEAD = ['шаг делает он — сам, не дожидаясь', 'шаг делает она', 'оба тянутся — и никто не решается', 'по очереди — то он, то она'];
const WHERE = ['дома, вдвоём', 'на кухне', 'у окна', 'на крыше', 'на улице — снег или дождь', 'в ресторане', 'в машине', 'на людях — сдержанно', 'по телефону'];
const PACE = ['медленно — слоубёрн, без спешки', 'легко и тепло', 'неловко и смешно', 'всерьёз — без шуток', 'на грани — вот-вот скажет'];
const WORDS = ['почти молча — взглядами и руками', 'шёпотом', 'говорят не замолкая', 'по-русски', 'своими прозвищами'];
const ACCENT = ['взгляды', 'руки', 'его мысли — что не говорит вслух', 'дыхание рядом', 'запах и тепло', 'музыка фоном', 'снег за окном', 'свет — свеча, лампа, гирлянда', 'старомодно, как в сороковых', 'кольцо на пальце', 'ладонь на животе — малыш'];

const T = {
    lead: ['он — сам, без повода', 'она', 'оба разом — и смеются над этим', 'никто не решается — помогает случай', 'он — неловко и по-старомодному'],
    what: ['танец', 'признание', 'поцелуй украдкой', 'подарок-мелочь', 'разговор по душам', 'прогулка', 'забота — чай, плед, руки', 'воспоминание о начале', 'план на будущее', 'старая песня', 'записка'],
    where: ['дома, на кухне', 'у окна', 'на крыше', 'на улице, в снег', 'в машине', 'в постели — до сна', 'там, где застало'],
    mood: ['тихо и тепло', 'смешно и неловко', 'всерьёз — до комка в горле', 'игриво', 'сонно', 'с ноткой грусти'],
    snag: ['без помех', 'звонок в самый момент', 'кошка', 'кто-то за стеной', 'кто-то войдёт', 'её упрямство', 'его неловкость'],
    end: ['тишиной вдвоём', 'смехом', 'поцелуем', 'обещанием', 'засыпают рядом', 'недосказанным — на потом'],
};
const LABEL = { lead: 'кто делает шаг', what: 'что', where: 'где', mood: 'настроение', snag: 'помеха', end: 'чем кончится' };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const ROM = /люблю|любит|поцел|обнял|обним|нежн|скучал|скучаю|свидан|за руку|признал|прости меня|останься|не уходи|прижал[аи]? к себе|в висок|лбом к/i;

function cfg() {
    const s = A.settings();
    if (!s.romance || typeof s.romance !== 'object') s.romance = {};
    if (s.romance.hearts === undefined) s.romance.hearts = true;
    return s.romance;
}
const heartsOn = () => cfg().hearts !== false && A.settings().enabled !== false;

function M() {
    const cm = A.chatMeta();
    if (!cm.romance || typeof cm.romance !== 'object') cm.romance = {};
    const s = cm.romance;
    if (!s.dice || typeof s.dice !== 'object') s.dice = {};
    return s;
}
const clamp = (v, a, b) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : a; };
const str = (v, n = 0) => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); return n && s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const arr = (v) => (Array.isArray(v) ? v : []);
const bondOn = () => { try { return !!A.moodNow?.()?.bondOn; } catch { return false; } };
const intimOn = () => { try { const n = A.moodNow?.(); return !!(n?.intimOn || A.chatMeta().heat?.cur); } catch { return false; } };

// ───────────── Сердца в сцене ─────────────

function wanted(i) {
    if (!heartsOn()) return false;
    if (bondOn() || M().cur) return true;
    return ROM.test(A.plainText(A.chatArr()[i]?.mes || '').slice(0, 6000));
}

const RULE = `
heart — что между ними в этой сцене, если она держится на чувствах или на романтике (свидание, признание, примирение, нежность, утешение, тоска в разлуке), иначе null: {"date":false,"beat":"на какой ноте сцена сейчас, 3-8 слов","unsaid":"что повисло между ними несказанным, 4-12 слов, или пусто","dist":"где они друг относительно друга: через стол / плечом к плечу / в обнимку / по телефону — 2-6 слов","who":[{"name":"имя","open":40,"shows":"как это видно снаружи: взгляд, руки, голос — 4-12 слов","inside":"что у него внутри и не сказано вслух, 6-16 слов","wants":"чего ему хочется прямо сейчас (взять за руку, сказать «останься», поцеловать), 3-10 слов"}]}. open — насколько он раскрылся в этой сцене, 0-100: 0 — закрыт, держит дистанцию; 50 — тепло, но главное не сказано; 90+ — всё сказано и сделано. date — true, если это свидание или они вышли вдвоём ради друг друга. У игрока ({{user}}) — только open и shows, inside и wants пустые: что у неё внутри, знает только она. Только по тексту поста.`;

export function romanceChron(i) {
    if (!A?.hasChat?.() || !wanted(i) || intimOn()) return null;
    const c = M().cur;
    const user = A.shortName(A.canonName(A.ctx().name1));
    return {
        key: '"heart": null',
        rule: RULE.replace('{{user}}', user),
        tokens: 260,
        input: c ? `Сердца в сцене до этого поста: ${c.dist ? `${c.dist}; ` : ''}${c.who.map(w => `${A.shortName(w.name)} — ${w.open}/100`).join(', ')}` : '',
    };
}

/**
 * Новая глава (сменилось место) — «держать» из Пульта романтики гаснет, как «держать» близости с концом сцены.
 * Зовётся и перед ответом (заметка собирается раньше команд — устаревшее не уйдёт), и после поста. → поменялось ли.
 */
function chapterGate() {
    const s = M();
    try {
        const L = A.chapters?.() || [];
        const ch = L.length ? (L[L.length - 1]?.start ?? -1) : -1;
        if (s.ch === ch) return false;
        const was = s.ch;
        s.ch = ch;
        if (was !== undefined) A.cueClear?.(SRC);
        return true;
    } catch { return false; }
}

export function romanceAfterPost(i, j) {
    if (!A?.hasChat?.()) return;
    const s = M();
    let changed = chapterGate();
    if (heartsOn()) {
        const h = j?.heart;
        if (h && typeof h === 'object') {
            const user = A.canonName(A.ctx().name1);
            s.cur = {
                mes: i, date: h.date === true || h.date === 'true', beat: str(h.beat, 90), unsaid: str(h.unsaid, 140), dist: str(h.dist, 70),
                who: arr(h.who).slice(0, 3).map(w => {
                    const name = A.canonName(str(w?.name, 50));
                    const me = A.sameName(name, user);
                    return { name, open: clamp(w?.open, 0, 100), shows: str(w?.shows, 140), inside: me ? '' : str(w?.inside, 180), wants: me ? '' : str(w?.wants, 110) };
                }).filter(w => w.name),
            };
            changed = true;
        } else if (s.cur && !bondOn() && i !== s.cur.mes) { s.cur = null; changed = true; }
    }
    // расклад кубика ушёл модели с этим ответом
    if (s.dice.armed) { s.dice.armed = false; s.dice.sent = true; changed = true; }
    if (changed) { A.saveMeta(); A.updatePrompt?.(); }
}

export function romancePrompt(type) {
    if (!A?.hasChat?.() || type === 'quiet' || type === 'impersonate') return '';
    if (chapterGate()) A.saveMeta();
    const s = M();
    const out = [];
    if (s.dice.armed && s.dice.cur) out.push(`[Кубик романтики — расклад на эту сцену: ${Object.keys(T).map(k => `${LABEL[k]} — ${s.dice.cur[k]}`).join('; ')}. Веди сцену так, естественно, без объявлений; что не ложится в момент — оставь на потом.]`);
    const c = s.cur;
    if (heartsOn() && c && !intimOn() && (bondOn() || A.lastAiIndex?.() - c.mes <= 2)) {
        const user = A.canonName(A.ctx().name1);
        const who = c.who.map(w => {
            const me = A.sameName(w.name, user);
            return `${A.shortName(w.name)} — раскрылся на ${w.open}/100${w.shows ? ` (${w.shows})` : ''}${!me && w.inside ? `; внутри: ${w.inside}` : ''}${!me && w.wants ? `; хочется: ${w.wants}` : ''}`;
        });
        const head = [c.beat && `на ноте — ${c.beat}`, c.dist && `между ними — ${c.dist}`, c.unsaid && `несказанное: ${c.unsaid}`].filter(Boolean).join('; ');
        out.push(`[Сердца в сцене: ${head ? `${head}. ` : ''}${who.join(' | ')}. Продолжай отсюда: раскрытость не прыгает к ста за одну фразу и не падает без причины; дистанция сокращается шагами — без телепорта в объятия; то, что внутри и не сказано, живёт в мыслях и авторской речи (молчание не пустое) — вслух, только когда момент созрел; за ${A.shortName(user)} не думай и не решай.]`);
    }
    return out.join('\n');
}

/** Для соседей (Будуар): свидание ли сейчас и что в «Сердцах». */
export function heartsNow() { const c = M().cur; return c ? { date: !!c.date, cur: c } : null; }

// ───────────── вид: Сердца, кубик, пульт ─────────────

export function heartsSceneHtml() {
    if (!A?.hasChat?.() || !heartsOn()) return '';
    const c = M().cur;
    if (!c) return '';
    const user = A.canonName(A.ctx().name1);
    return `${A.sec('Сердца в сцене', c.date ? 'свидание' : '')}
    <div class="lf-lu lf-hrt">
        ${c.beat || c.dist ? `<div class="lf-lu-pose">${esc([c.beat, c.dist].filter(Boolean).join(' · '))}</div>` : ''}
        ${c.who.map(w => `<div class="lf-lu-w"><div class="lf-lu-h">${A.ava(w.name, 'xs')}<b>${esc(A.shortName(w.name))}</b><small>раскрылся</small></div>
            <div class="lf-lu-edge"><i><u style="width:${w.open}%"></u></i><b>${w.open}</b></div>
            ${w.shows ? `<p>${esc(w.shows)}</p>` : ''}
            ${w.inside && !A.sameName(w.name, user) ? `<p class="lf-lu-body">💭 ${esc(w.inside)}</p>` : ''}
            ${w.wants && !A.sameName(w.name, user) ? `<small class="lf-lu-wear">хочется: ${esc(w.wants)}</small>` : ''}</div>`).join('')}
        ${c.unsaid ? `<div class="lf-hint">🤐 несказанное: ${esc(c.unsaid)}</div>` : ''}
    </div>`;
}

function roll(only = '') {
    const d = M().dice;
    d.cur = d.cur || {};
    for (const k of Object.keys(T)) if (!only || only === k) d.cur[k] = pick(T[k].filter(x => x !== d.cur[k]));
    d.armed = false;
}

export function romDiceSceneHtml() {
    if (!A?.hasChat?.()) return '';
    const d = M().dice;
    if (!d.cur) return '';
    return `${A.sec('Кубик романтики', d.armed ? 'уйдёт в следующий ответ' : d.sent ? 'ушло модели' : '')}
    <div class="lf-dc">${Object.keys(T).map(k => `<button class="lf-dc-r" data-act="rmc-one" data-k="${k}"><small>${LABEL[k]}</small><b>${esc(d.cur[k])}</b><i>🎲</i></button>`).join('')}</div>
    <div class="lf-actions tight"><button class="lf-btn" data-act="rmc-roll">🎲 Перебросить всё</button><button class="lf-btn${d.armed ? '' : ' primary'}" data-act="rmc-arm">${d.armed ? 'Отменить' : `${A.icon('zap')} В следующий ответ`}</button><button class="lf-btn ghost" data-act="rmc-x">${A.icon('x')}</button></div>`;
}

const group = (title, key, list) => `<div class="lf-cue-g"><small>${title}</small><div class="lf-chips wrap">${list.map(t => A.cueChip(SRC, key || `acc:${t}`, key ? `${title} — ${t}` : t, { label: t })).join('')}</div></div>`;

/** Пульт романтики — ручное управление (как Пульт близости): «сейчас» — в один ответ, «держать» — до новой главы. */
export function romancePultHtml() {
    if (!A?.hasChat?.()) return '';
    let bd = '';
    try { bd = globalThis.Buduar?.romPultHtml?.() || ''; } catch { /* */ }
    return `${A.sec('Пульт романтики', 'твой тап — в промпт')}
    <div class="lf-cue-g"><small>сейчас — в следующий ответ</small><div class="lf-chips wrap">${NOW.map(t => A.cueChip(SRC, `now:${t}`, t, { once: true })).join('')}</div></div>
    ${group('кто делает шаг', 'lead', LEAD)}
    ${group('где', 'where', WHERE)}
    ${group('темп', 'pace', PACE)}
    ${group('слова', 'words', WORDS)}
    ${group('акценты', '', ACCENT)}
    ${bd ? `<div class="lf-cue-g"><small>Будуар — их романтика на эту сцену</small>${bd}</div>` : '<div class="lf-hint">Его жесты, слова и «никогда» — в Будуаре: плитка «💌 Романтика».</div>'}
    ${A.cueOwnHtml(SRC)}
    ${A.cueStripHtml(SRC)}
    <div class="lf-hint">«Держать» горит, пока не тапнешь ещё раз, и гаснет само, когда сменится глава (место). Оттенок — по душам, признание, утешение… — выше, в «Близость».</div>`;
}

export function romanceClick(act, el) {
    if (!act.startsWith('rmc-')) return false;
    const d = M().dice;
    if (act === 'rmc-roll') { roll(); d.sent = false; }
    if (act === 'rmc-one') { roll(el.dataset.k); d.sent = false; }
    if (act === 'rmc-arm') { d.armed = !d.armed; d.sent = false; }
    if (act === 'rmc-x') { d.cur = null; d.armed = false; d.sent = false; }
    A.saveMeta(); A.updatePrompt(); A.render();
    return true;
}

/** Строки для «Что записал пост»: что «Сердца» взяли из поста. */
export function romanceRecs(i) {
    const c = M().cur;
    if (!c || c.mes !== i) return [];
    return [{ id: 'rmh', g: 'Романтика', icon: 'heart', t: `сердца: ${c.who.map(w => `${A.shortName(w.name)} ${w.open}/100`).join(', ')}${c.date ? ' · свидание' : ''}`, del: async () => { M().cur = null; A.saveMeta(); A.updatePrompt?.(); } }];
}
