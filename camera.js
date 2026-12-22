// 🎥 Камера (1.3) — крупный план, глубина и контроль кодом. По посту «Эманации» «Режиссёр в голове нейросети»
// (11.12.2026, её слова: «Вот это классная штука нам надо»; «заебал лить воду про погоду (что тоже хорошо, но не ВМЕСТО)
// и забывать про важные детали или пробегать по вершкам чувственные диалоги, жесты, чувства»). Идея оттуда, код свой.
//  • Крупный план. Код (дёшево, без модели) смотрит конец её поста — там она отдаёт ход; середину она обычно проживает
//    сама, и всё подряд оттуда превратилось бы в пересказ её же поста. Ищет: куда направлено внимание и через какое
//    чувство (взгляд, слух, касание, запах, вкус, чутьё), её прикосновения к другому, её последние слова.
//    «Не пропусти» тем же запросом (join) читает пост ЦЕЛИКОМ (1.3.1 — раньше разбору уходили первые 4000 знаков)
//    и уточняет: что оставлено ответу — в конце или в середине, — с ключами-синонимами. Модель получает: что показать
//    крупным планом и как — по чувству; фон — штрихом.
//  • Глубина — Хлёстко / Обычно / Подробно / Максимум. Объём — от обычного у этого персонажа в этом чате
//    (медиана последних ответов, написанных в «Обычно»), «Обычно» объём не трогает (его ведут пресет и «Темп»).
//  • Контроль кодом. После ответа код считает слова, абзацы, предложения; ищет деталь по ключам и сколько о ней слов;
//    считает воду — предложения про погоду и обстановку, и не с них ли начат ответ. Не прошёл — «Вкус» держит ответ под
//    дымкой, и тот переписывается «по замечанию» (тот же ответ, исправленный, — fix.js), один раз на её пост
//    (общий счёт с Контролёром); дальше — чип под ответом.
// Чистые функции (camProse, camMeasure, camBeats, camCheckCore, camNoteText, camRemarkText) гоняются в node.

import { lenNorm } from './len.js';

let A = null;
let draft = [];             // что код видит в черновике (живьём, пока она пишет)
let draftTimer = null;
const open = new Set();     // раскрытые подробности под ответами
let barOpen = false;
let barAdd = false;

export function initCamera(api) {
    A = api;
    try {
        document.addEventListener('input', (ev) => { if (ev.target?.id === 'send_textarea') draftSoon(); }, true);
        const { eventSource, eventTypes: E } = A.ctx?.() || {};
        if (eventSource && E) {
            if (E.MESSAGE_SENT) eventSource.on(E.MESSAGE_SENT, (id) => { try { camSent(Number(id)); } catch (e) { console.warn('[Life] камера: пост', e); } });
            if (E.CHAT_CHANGED) eventSource.on(E.CHAT_CHANGED, () => { draft = []; barOpen = false; barAdd = false; open.clear(); setTimeout(() => { try { paintCamBar(); } catch { /* */ } }, 900); });
            for (const ev of [E.GENERATION_ENDED, E.GENERATION_STOPPED, E.MESSAGE_SWIPED, E.MESSAGE_DELETED]) if (ev) eventSource.on(ev, () => setTimeout(() => { try { paintCamBar(); } catch { /* */ } }, 400));
        }
    } catch { /* без таверны (тесты) */ }
}

const esc = (v) => A.esc(v);
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е');
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
const round = (n, k = 50) => Math.max(k, Math.round(n / k) * k);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

// ───────────── настройки и данные чата ─────────────

export const DEPTHS = [
    { id: 'brief', ico: '⚡', l: 'Хлёстко', hint: 'живой обмен репликами без воды' },
    { id: 'normal', ico: '◎', l: 'Обычно', hint: 'объём ведут пресет и «Темп» Вкуса — камера его не трогает' },
    { id: 'detailed', ico: '🔍', l: 'Подробно', hint: 'каждый момент развёрнут: тело, мысли, паузы, детали' },
    { id: 'max', ico: '🎬', l: 'Максимум', hint: 'кинематографично: время замедлено, каждая пылинка' },
];
const DEPTH_IDS = DEPTHS.map(d => d.id);
const depthOf = (id) => DEPTHS.find(d => d.id === id) || DEPTHS[1];

export const CHECKS = [
    { id: 'beat', t: 'деталь не раскрыта' },
    { id: 'skim', t: 'по верхам' },
    { id: 'water', t: 'вода вместо главного' },
    { id: 'len', t: 'объём не по режиму' },
];

function S() {
    const s = A.settings();
    if (!s.camera || typeof s.camera !== 'object') s.camera = {};
    const c = s.camera;
    if (c.on === undefined) c.on = true;
    if (!DEPTH_IDS.includes(c.depth)) c.depth = 'normal';
    if (c.auto === undefined) c.auto = true;
    if (c.bar === undefined) c.bar = true;
    if (!c.check || typeof c.check !== 'object') c.check = {};
    for (const k of CHECKS) if (c.check[k.id] === undefined) c.check[k.id] = true;
    if (!Number.isFinite(c.base)) c.base = 0;
    if (!c.fp || typeof c.fp !== 'object') c.fp = {};   // «так норм» — ложные тревоги по видам (на будущее, подкрутить пороги)
    return c;
}
function M() {
    const cm = A.chatMeta();
    if (!cm.camera || typeof cm.camera !== 'object') cm.camera = {};
    const m = cm.camera;
    if (!m.posts || typeof m.posts !== 'object') m.posts = {};
    if (!m.res || typeof m.res !== 'object') m.res = {};
    if (!Array.isArray(m.pend)) m.pend = [];
    return m;
}
export const camOn = () => { try { return !!A && A.settings().enabled !== false && S().on !== false; } catch { return false; } };
export const camAutoOn = () => { try { return camOn() && S().auto !== false; } catch { return false; } };
export function depthNow() {
    try { const d = A.hasChat?.() ? M().depth : null; return DEPTH_IDS.includes(d) ? d : S().depth; } catch { return 'normal'; }
}
/** «Темп» Вкуса не ставит свой ориентир длины, когда объём ведёт камера. */
export const camOwnsLength = () => { try { return camOn() && A.hasChat() && depthNow() !== 'normal'; } catch { return false; } };

const keyOf = (i) => { const m = A.chatArr()[i]; return m ? `${i}:${A.hash(m.mes || '')}` : ''; };
/** Её пост, на который сейчас отвечают (между ним и ответом — только служебное); свайп — пост перед последним ответом.
 *  Своя копия правила «Не пропусти» (reply.js): камера не зависит от того, кто раньше проснулся. */
function userIndexFor(type) {
    const chat = A.chatArr();
    for (let i = type === 'swipe' ? chat.length - 2 : chat.length - 1; i >= 0; i--) {
        const m = chat[i];
        if (!m || m.is_system) continue;
        return m.is_user ? i : -1;
    }
    return -1;
}
const varKey = (i) => { const m = A.chatArr()[i]; return m ? `${i}:${m.swipe_id ?? 0}` : ''; };
const userName = () => A.canonName(A.ctx().name1) || A.ctx().name1 || 'игрок';
const userShort = () => A.shortName(userName());
const speakerNow = () => A.canonName(A.ctx().name2 || '') || '';

// ───────────── проза поста ─────────────

const KEEP = new Set(['b', 'i', 'em', 'strong', 'u', 's', 'span', 'q', 'whisper', 'thought', 'memory', 'font', 'a', 'small', 'sup', 'sub', 'mark', 'del', 'ins', 'p', 'center']);
const PAIR = /<([a-zA-Z][\w-]*)\b[^>]*>((?:(?!<\1\b)[\s\S])*?)<\/\1\s*>/g;
const ICONIC = /^\s*(?:\p{Extended_Pictographic}|[⏳📌💭🗓📍🕊⚡🎲💫])/u;

/** То, что читает человек: без плашек, служебных блоков, картинок и разметки; строчные метки Life (шёпот, мысли) — текстом. */
export function camProse(mes) {
    let t = String(mes || '').replace(/<!--[\s\S]*?-->/g, ' ').replace(/```[\s\S]*?```/g, ' ');
    for (let k = 0; k < 10; k++) {
        const next = t.replace(PAIR, (all, tag, inner) => (KEEP.has(tag.toLowerCase()) ? inner : ' '));
        if (next === t) break;
        t = next;
    }
    t = t.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#?\w+;/g, ' ');
    return t.split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim())
        // хвосты плашек в markdown: списки, «**В сцене:**», строки со значками и столбиками
        .filter(l => l && !/^(?:[-•*]\s+\*\*|[-•*]\s+[^—–\s][^—–]{0,30}:\s|•\s|#{1,6}\s|\*\*[^*]{1,40}:\*\*|[│|])/.test(l) && !ICONIC.test(l) && (l.match(/\|/g) || []).length < 2)
        .join('\n');
}

const WORD = /[a-zа-яё]+(?:[-'’][a-zа-яё]+)*/gi;
const isSpeech = (line) => /^\s*(?:[—–-]\s|[«"“„])/.test(line);

/** Слова, абзацы, предложения (у каждого — абзац, число слов, реплика ли, слова в нижнем регистре). */
export function camMeasure(prose) {
    const paras = String(prose || '').split('\n').map(x => x.trim()).filter(x => (x.match(WORD) || []).length >= 1);
    const sents = [];
    let words = 0;
    paras.forEach((p, pi) => {
        const ws = p.match(WORD) || [];
        words += ws.length;
        const sp = isSpeech(p);
        for (const s of p.split(/(?<=[.!?…»"”*])\s+(?=[«"“„—–(*A-ZА-ЯЁ0-9])/)) {
            const w = s.match(WORD) || [];
            if (w.length >= 2) sents.push({ t: s.trim(), p: pi, w: w.length, sp: sp || isSpeech(s), toks: w.map(norm) });
        }
    });
    return { words, paras: paras.filter(p => (p.match(WORD) || []).length >= 3).length, sents };
}

// ───────────── словари ─────────────
// Формы: начало слова (с запасом на окончание) или «=слово» — точно. Группа через «|» — одно слово с беглыми гласными.

const tol = (f) => (f.length <= 3 ? 3 : f.length <= 5 ? 4 : 5);
const fits = (w, f) => (f[0] === '=' ? w === f.slice(1) : w.startsWith(f) && w.length <= f.length + tol(f));
const groupsOf = (src) => src.trim().split(/\s+/).map(g => g.split('|'));

// предметы, части тела, одежда, звуки, запахи — то, на что смотрят, что слушают и трогают
const KNOWN = groupsOf(`лиц щек|щеч скул подбородок|подбородк губ|губк =рот|=рта|=рту|=ртом =лоб|=лба|=лбу|=лбом висок|виск глаз =веко|=веки|=век|=веками ресниц бров =нос|=носа|=носу|=носом|=носик ноздр
=ухо|=уха|=уху|=ухом|=уши|=ушей|=ушам|=ушами|=ушах мочк =шея|=шеи|=шее|=шею|=шеей горл кадык плеч ключиц груд сосок|соск|сосочк живот|животик пупок|пупк =бок|=бока|=боку|=боком|=боков|=бокам
ребр|=ребра|=ребер спин лопатк позвоночн поясниц бедр|бедер ягодиц задниц попк кож =тело|=тела|=телу|=телом|=тел|=телами рук|руч ладон|ладош палец|пальц|пальч костяшк запясть локот|локт предплечь кулак|кулач ногот|ногт
=нога|=ноги|=ноге|=ногу|=ногой|=ног|=ногам|=ногами|=ногах колен|коленк щиколот лодыжк ступн =стопа|=стопы|=стопе|=стопу|=стопой|=стоп пятк волос кудр пряд|прядь|прядк макушк затылок|затылк загривок|загривк вен =пульс|=пульса|=пульсом сердц
шрам рубец|рубц =шов|=шва|=шву|=швом|=швы|=швов ожог синяк ссадин порез царапин =рана|=раны|=ране|=рану|=раной|=ран|=ранами|=ранах бинт повязк пластыр протез металл =порт|=порта|=порту|=портом татуир|тату член клитор родинк веснушк морщин щетин бород =усы|=усов|=усами дыхани слез|слезинк
рубашк|рубах футболк майк свитер =худи толстовк кофт пиджак куртк пальто шарф плать юбк брюк штан джинс шорт бель лифчик бюстгальтер трусик|трус носк|носоч ботинк сапог туфл =кеды|=кедах халат пижам полотенц плед одеял простын подушк воротник ворот пуговиц ремень|ремн пряжк кольц|колечк цепочк жетон серьг браслет =часы|=часов|=часами очк шапк перчатк капюшон маск галстук бретельк лямк подол рукав
письм записк конверт коробк|коробочк сверток|свертк фото снимок|снимк экран телефон сообщени ключ =нож|=ножа|=ножом|=ножи пистолет ствол =пуля|=пули|=пулю|=пулей кружк чашк стакан бокал бутылк тарелк книг тетрад дневник рисунок|рисунк надпис пятн =след|=следы|=следа|=следов =кровь|=крови|=кровью букет цветок|цветк|цветы|цвето лепест свеч зеркал =дверь|=двери|=дверью|=дверей ящик шкатулк медальон кулон подвеск игрушк медвед|медвеж
шорох скрип стук звук =шаг|=шаги|=шагов|=шагами|=шагах голос шум звон =гул|=гула|=гулом|=гуле треск плеск писк вздох смех плач всхлип стон рык хрип шепот музык песн|песен мелоди сирен гудок|гудк хлопок|хлопк выстрел вибрац мурлык мяук =лай|=лая|=лаем скрежет шелест шуршани
запах аромат =духи|=духов|=духами одеколон табак =дым|=дыма|=дымом кофе =чай|=чая|=чаем виски шоколад мят ванил лимон =мыло|=мыла|=мылом|=мыле|=мылу шампун порох бензин хлеб кетчуп =мед|=меда|=медом кориц сахар карамел клубник вишн яблок мандарин апельсин хво
тень|тени|теня силуэт свет блеск отблеск движени фигур отражени узор`);

// погода и небо — главный признак «воды»; улица и обстановка — второй
const W1 = groupsOf(`снег снеж метел вьюг дожд ливн ливен морос туман мороз ветер ветр ветерк гроз гром молни слякот сугроб налед =иней|=инея|=инеем изморос сосульк облак =туча|=тучи|=туче|=тучу|=тучей|=туч|=тучами небо|неба|небе|небом небес солнц солнечн
закат рассвет сумерк =луна|=луны|=луне|=луну|=луной лунн звезд оттепел буран пург поземк =хлопья|=хлопьями|=хлопьев снежинк =капель|=капелью погод листопад гололед заснеж заиндевел морозн`);
const W2 = groupsOf(`улиц город фонар сирен такси трафик крыш небоскреб гудзон набережн прохож ставн жалюзи подоконн батаре радиатор сквозняк торшер квартал авеню тротуар асфальт
=окно|=окна|=окне|=окну|=окном|=окон|=окнами|=окнах окошк стекл =рама|=рамы|=раме|=раму|=рамой|=рамам|=рамами карниз балкон =двор|=двора|=дворе|=двору|=двором переулк|переулок =парк|=парка|=парке|=парком сквер деревь листв фрамуг`);
const inGroups = (w, groups) => groups.find(g => g.some(f => fits(w, f))) || null;

const PERSON = new Set('я ты он она оно мы вы они меня тебя его ее него нее нас вас их них мне тебе ему ей нему ней нам вам им ним ними мной тобой нем нем себя себе собой сам сама сами'.split(' '));

const STOP = new Set(`я ты он она оно мы вы они меня тебя его ее него нее нас вас их них мне тебе ему ей нему ней нам вам им ним ними мной мною тобой нем собой себя себе сам сама само сами самого самой самому
свой своя свое свои своего своей своему свою своим своими своих мой моя мое мои моего моей моему мою моим моими моих твой твоя твое твои твоего твоей твоему твою твоим твоими твоих наш наша наше наши нашего нашей нашему нашу нашим нашими наших ваш ваша ваше ваши
этот эта это эти этого этой этому эту этим этими этих тот та то те того той тому ту тем теми тех такой такая такое такие весь вся все всего всей всему всю всем всеми всех кто что какой какая какое чей чья
в во на к ко по о об обо от до из у за с со над под при про через между перед передо для без около возле вокруг вдоль сквозь мимо после
и а но или да же ли бы не ни лишь только даже уже еще вот вон как так будто словно точно чтобы если когда пока потом тогда теперь сейчас вдруг наконец сразу снова опять тоже также
тихо медленно осторожно нежно жадно коротко крепко сильно мягко легко долго быстро резко чуть едва слегка совсем очень почти прямо туда сюда оттуда отсюда здесь там тут где куда откуда вместе рядом близко далеко ближе дальше
вверх вниз вперед назад внутрь наружу обратно насквозь поперек глубоко высоко низко широко тепло горячо холодно сладко больно ласково бережно неторопливо торопливо внимательно пристально молча тихонько потихоньку немного много мало раз разом
один одна одно одни одного одной одному одну одним двое трое два две три четыре пять шесть семь восемь девять десять сто первый первая второй обеими обоими обе оба
друг друга другу другом время вид взгляд взглядом внимание внимания секунду минуту миг мгновение момент каждый каждая каждое каждого каждой что-то кто-то что-нибудь где-то куда-то как-то чем-то чего-то`.split(/\s+/));
const ADJ = /(?:ый|ий|ой|ая|яя|ое|ее|ые|ие|ого|его|ому|ему|ым|им|ую|юю|ых|их|ыми|ими)$/;
const VERBISH = /(?:ла|ли|лся|лась|лись|ться|ть|вшись|вши|ясь|аясь)$/;
const ENDS = ['иями', 'ями', 'ами', 'ием', 'иям', 'иях', 'ией', 'ого', 'его', 'ому', 'ему', 'ыми', 'ими', 'ой', 'ей', 'ий', 'ый', 'ая', 'яя', 'ое', 'ее', 'ую', 'юю', 'ом', 'ем', 'ам', 'ям', 'ах', 'ях', 'ов', 'ев', 'ью', 'ия', 'ие', 'ии', 'ье', 'ья', 'ьи', 'ы', 'и', 'а', 'я', 'у', 'ю', 'е', 'о', 'ь', 'й'];

/** Основа слова — начало без окончания (не короче трёх букв). */
export function stem(w) {
    w = norm(w);
    for (const e of ENDS) if (w.endsWith(e) && w.length - e.length >= 3) return w.slice(0, -e.length);
    return w;
}

/** Ключ для поиска слова в ответе: группа форм из словаря или основа. known — слово из словаря. */
export function keyOf1(word) {
    const w = norm(word);
    const g = inGroups(w, KNOWN) || inGroups(stem(w), KNOWN);
    if (g) return { key: g.join('|'), known: true, base: g[0].replace(/^=/, '') };
    const s = stem(w);
    return { key: s, known: false, base: s };
}

/** Ключи из фразы: существительные (словарные — всегда, прочие — только если generic). До трёх. */
export function keysOf(phrase, generic = false) {
    const out = [];
    let known = false;
    for (const raw of String(phrase || '').match(WORD) || []) {
        const w = norm(raw);
        if (w.length < 3 || STOP.has(w)) continue;
        const k = keyOf1(w);
        if (k.known) { known = true; if (!out.includes(k.key)) out.push(k.key); continue; }
        if (!generic || w.length < 4 || (ADJ.test(w) && w.length > 4) || VERBISH.test(w) || (/о$/.test(w) && w.length >= 5)) continue;
        if (k.key.length >= 3 && !out.includes(k.key)) out.push(k.key);
    }
    return { keys: out.slice(0, 4), known };
}

// ───────────── чувства ─────────────

export const SENSE = {
    'взгляд': { ico: '👁', how: 'как это выглядит вблизи — форма, цвет, свет, фактура, мелочи, которых не видно издалека' },
    'слух': { ico: '👂', how: 'каков звук — откуда, на что похож, громкость и ритм, что за ним стоит' },
    'касание': { ico: '✋', how: 'что под пальцами и что чувствует {S} — тепло, вес, фактура, отклик тела, что дёрнулось внутри' },
    'запах': { ico: '👃', how: 'чем пахнет — оттенки, сила, откуда, что всплывает в памяти' },
    'вкус': { ico: '👅', how: 'вкус и его оттенки — текстура, температура, послевкусие' },
    'чутьё': { ico: '🌀', how: 'что именно не так — конкретной деталью, которую она уловила' },
    'жест': { ico: '🤲', how: 'как это выглядит и что этот жест делает с {S}' },
    'слова': { ico: '💬', how: 'что эти слова сделали с {S} — тело, мысль, пауза — и только потом ответ (или почему молчит)' },
    'чувство': { ico: '💗', how: 'откликнуться на её чувство в глубину — телом, мыслью, словом, без скороговорки' },
    'своё': { ico: '🎯', how: 'показать это крупно и подробно' },
};
const SENSE_IDS = Object.keys(SENSE);
const howOf = (s, who) => (SENSE[s]?.how || SENSE['своё'].how).replaceAll('{S}', who || 'тот, кого это касается');

// глаголы: сильные — попытка воспринять (код верит им и без словаря); обычные — только со словарным предметом
const RX = (src) => new RegExp(`(?<![а-я])(?:${src})(?![а-я])`, 'g');
const VERBS = [
    { s: 'взгляд', strong: true, re: RX('присматрива[а-я]*|присмотрел[а-я]*|присмотрев[а-я]*|всматрива[а-я]*|всмотрел[а-я]*|всмотрев[а-я]*|вглядыва[а-я]*|вгляделс[а-я]*|вглядев[а-я]*|разглядыва[а-я]*|разглядел[а-я]*|разглядев|рассматрива[а-я]*|рассмотрел[а-я]*|рассмотрев|приглядыва[а-я]*|пригляделс[а-я]*|изучал[а-я]*\\s+взглядом|изучая\\s+взглядом') },
    { s: 'взгляд', re: RX('смотрел[а-я]*|смотрит|смотрю|смотря|посмотрел[а-я]*|посмотрев|глядел[а-я]*|глядя|глядит|взглянул[а-я]*|взглянув|глянул[а-я]*|глянув|уставил[а-я]*|уставив[а-я]*|пялил[а-я]*|любовал[а-я]*|засмотрел[а-я]*|заметил[а-я]*|заметив|увидел[а-я]*|увидев|не\\s+сводил[а-я]*\\s+глаз\\s+с') },
    { s: 'слух', strong: true, re: RX('прислушива[а-я]*|прислушал[а-я]*|прислушав[а-я]*|вслушива[а-я]*|вслушал[а-я]*|вслушав[а-я]*') },
    { s: 'слух', re: RX('слушал[а-я]*|слушая|слышал[а-я]*|услышал[а-я]*|услышав|расслышал[а-я]*|уловил[а-я]*|уловив') },
    { s: 'запах', strong: true, re: RX('нюхал[а-я]*|нюхая|понюхал[а-я]*|понюхав|принюхива[а-я]*|принюхал[а-я]*|принюхав[а-я]*|учуял[а-я]*|почуял[а-я]*\\s+запах|вдыхал[а-я]*|вдыхая|вдохнул[а-я]*\\s+(?:запах|аромат)|втянул[а-я]*\\s+(?:носом|запах)') },
    { s: 'вкус', strong: true, re: RX('попробовал[а-я]*|попробовав|пробовал[а-я]*|пробуя|распробовал[а-я]*|отпил[а-я]*|отпив|отхлебнул[а-я]*|пригубил[а-я]*|смаковал[а-я]*|смакуя|слизнул[а-я]*|облизал[а-я]*') },
    { s: 'касание', strong: true, re: RX('ощупыва[а-я]*|ощупал[а-я]*|ощупав|нащупал[а-я]*|нащупав|нащупыва[а-я]*') },
    { s: 'касание', re: RX('коснул[а-я]*|коснувш[а-я]*|касал[а-я]*|касаясь|прикоснул[а-я]*|прикоснувш[а-я]*|прикасал[а-я]*|прикасаясь|дотронул[а-я]*|дотронувш[а-я]*|тронул[а-я]*|тронув|трогал[а-я]*|трогая|гладил[а-я]*|гладя|погладил[а-я]*|погладив|поглаживал[а-я]*|поглаживая|провел[а-я]*|проведя|проводил[а-я]*|проводя|положил[а-я]*|положив|взял[а-я]*|взяв|обхватил[а-я]*|обхватив|сжал[а-я]*|сжав|сжимал[а-я]*|сжимая|стиснул[а-я]*|стиснув|прижал[а-я]*|прижав[а-я]*|прижимал[а-я]*|прижимая[а-я]*|поцеловал[а-я]*|поцеловав|целовал[а-я]*|целуя|чмокнул[а-я]*|потерл[а-я]*|потерев[а-я]*|терл[а-я]*|терлась|уткнул[а-я]*|уткнувш[а-я]*|обнял[а-я]*|обняв|обнимал[а-я]*|обнимая|прикусил[а-я]*|прикусив|укусил[а-я]*|укусив|лизнул[а-я]*|лизнув|облизнул[а-я]*|ущипнул[а-я]*|щелкнул[а-я]*|зарыл[а-я]*|зарывшись|перебирал[а-я]*|перебирая|ткнул[а-я]*|ткнувшись|накрыл[а-я]*|накрыв|обвил[а-я]*|обвив|массировал[а-я]*|разминал[а-я]*|растирал[а-я]*|царапнул[а-я]*|пощекотал[а-я]*|подула\\s+на') },
    { s: 'чутьё', strong: true, re: RX('почуял[а-я]*\\s+неладное|чуял[а-я]*\\s+неладное|шестым\\s+чувством') },
];
const SELF = /(?<![а-я])(?:свой|своя|свое|свои|своего|своей|своему|свою|своим|своими|своих|себе|себя|собой|собственн[а-я]*)(?![а-я])/;
// «к другому»: в её посте от третьего лица «её» — это она сама; другой — «его/ему» (у игрока-мужчины — наоборот)
const OTHER_M = /(?<![а-я])(?:его|ему|него|нему|ним|нем|их|им|ними)(?![а-я])/;
const OTHER_F = /(?<![а-я])(?:ее|ей|нее|ней|их|им|ними)(?![а-я])/;
const BOUND = /[,.;:!?…()\n«»"“”]|\s[—–]\s|\s(?:и|а|но|пока|когда|чтобы|потому|будто|словно|как|хотя|пусть|лишь)\s/;

/** Её пол по её посту: женские прошедшие (-ла, -лась) против мужских. Неясно — женский (в этой истории игрок — Хеди). */
function femOf(text) {
    const t = norm(text);
    const f = (t.match(/(?<![а-я])[а-я]{2,}(?:ла|лась)(?![а-я])/g) || []).length;
    const m = (t.match(/(?<![а-я])[а-я]{2,}[аеиоуыя](?:л|лся)(?![а-я])/g) || []).length;
    return f >= m * 0.6;
}
/** Глагол в прошедшем времени не её рода — это сделал кто-то другой (она пересказывает его ход). */
function otherGender(verb, fem) {
    const v = norm(verb).split(/\s+/)[0];
    if (/(?:ла|лась)$/.test(v)) return !fem;
    if (/[аеиоуыя](?:л|лся)$/.test(v)) return fem;
    return false;   // деепричастие, настоящее, множественное — не знаем, считаем её
}

/** Её последний пост → реплика и авторская речь отдельно (мысли *курсивом* — её, их другие не знают). */
export function splitSpeech(para) {
    const narr = [], speech = [];
    const dialog = /^\s*[—–-]\s/.test(String(para || ''));
    let p = String(para || '').replace(/\*[^*\n]{1,600}\*/g, ' ');
    // «…» в авторской речи — цитата или внутренний голос; реплика — только в строке, что начата с тире
    p = p.replace(/«[^»]{1,400}»/g, (q) => { if (dialog) speech.push(q.slice(1, -1)); return ' '; });
    // граница реплики и ремарки — тире после знака («…, — сказала она. — …»); тире посреди фразы — просто тире
    const parts = (s) => s.split(/(?<=[,.!?…])\s+[—–]\s/).forEach((x, k) => (k % 2 === 0 ? speech : narr).push(x));
    if (dialog) parts(p.replace(/^\s*[—–-]\s*/, ''));
    else {
        const k = p.search(/:\s*[—–]\s/);
        if (k >= 0) { narr.push(p.slice(0, k)); parts(p.slice(k).replace(/^:\s*[—–]\s*/, '')); } else narr.push(p);
    }
    return { narr: narr.map(s => s.trim()).filter(Boolean), speech: speech.map(s => s.trim()).filter(s => (s.match(WORD) || []).length >= 2) };
}

const isDirector = (l) => /^\s*(?:\[\s*ooc|\(\(|\/[^/]{2,}\/\s*$)/i.test(l) || /^\s*\*[^*]+\*\s*$/.test(l);

/**
 * Крупные планы по коду: конец её поста (последние 35% абзацев, 2–5) → [{ s, what, keys, strong, src: 'code', at }].
 * Сильные (попытка воспринять, «присматривается к…») — первыми; обычные — только со словарным предметом и, у касаний,
 * когда это к другому, а не к себе. Плюс её последняя реплика — «слова» (без ключей: её код не проверяет).
 */
export function camBeats(text) {
    const prose = camProse(text);
    const paras = prose.split('\n').map(x => x.trim()).filter(x => x && !isDirector(x));
    if (!paras.length) return [];
    const k = clamp(Math.round(paras.length * 0.35), Math.min(2, paras.length), 5);
    const tail = paras.slice(-k);
    const fem = femOf(prose);
    const OTHER = fem ? OTHER_M : OTHER_F;
    const found = [];
    let words = null;
    tail.forEach((para, pi) => {
        const { narr, speech } = splitSpeech(para);
        if (speech.length) words = { s: 'слова', what: clip(speech[speech.length - 1], 90), keys: [], strong: false, src: 'code', at: pi * 100 + 99 };
        narr.forEach((part, ni) => {
            const t = norm(part);
            for (const v of VERBS) {
                v.re.lastIndex = 0;
                for (const m of t.matchAll(v.re)) {
                    if (otherGender(m[0], fem)) continue;
                    let rest = t.slice(m.index + m[0].length);
                    if (v.s === 'взгляд' && !v.strong) {        // «смотрела на / в …» — предмет после предлога
                        const p = rest.match(/^\s*(?:\S+\s+){0,2}?(?:на|в|во|к|ко|по|за)\s/);
                        if (p) rest = rest.slice(p[0].length);
                    }
                    const obj = rest.split(BOUND)[0].trim().split(/\s+/).slice(0, 8).join(' ').replace(/^(?:к|ко|на|в|во|по|за|о|об|у|с|со|до|от)\s+/, '');
                    if (v.s === 'чутьё') { found.push({ s: 'чутьё', what: clip(part, 60), keys: [], strong: true, src: 'code', at: pi * 100 + ni * 10 }); continue; }
                    if (!obj) continue;
                    const { keys, known } = keysOf(obj, !!v.strong);
                    if (!keys.length) continue;
                    if (!v.strong && !known) continue;
                    if (v.s === 'касание' && !v.strong && !OTHER.test(obj) && (SELF.test(obj) || !OTHER.test(t.slice(Math.max(0, m.index - 30), m.index)))) continue;
                    found.push({ s: v.s, what: clip(obj, 70), keys, strong: !!v.strong, src: 'code', at: pi * 100 + ni * 10 + Math.min(9, Math.floor(m.index / 40)) });
                }
            }
        });
    });
    // одно и то же место двумя глаголами — одно; сильные первыми, потом поздние
    const uniq = [];
    for (const b of found.sort((a, b2) => (b2.strong - a.strong) || (b2.at - a.at))) if (!uniq.some(x => overlap(x, b))) uniq.push(b);
    const pick = uniq.slice(0, 2);
    if (words && !pick.some(x => x.s === 'слова')) pick.push(words);
    return pick.sort((a, b) => a.at - b.at).map(({ at, ...b }) => b);
}

const formsOf = (b) => arr(b.keys).flatMap(k => String(k).split('|')).filter(Boolean);
const overlap = (a, b) => { const fa = formsOf(a), fb = formsOf(b); return fa.some(f => fb.includes(f)) || (!!a.what && norm(a.what) === norm(b.what)); };
export const sigOf = (b) => `${b.s}:${formsOf(b).slice(0, 2).join('+') || norm(b.what).slice(0, 24)}`;

// ───────────── проверка ─────────────

function personHit(w, names) { return PERSON.has(w) || names.some(n => n.length >= 3 && w.startsWith(n)); }

/** Вода: предложения про погоду, небо, улицу и обстановку (реплики не в счёт). { n, of, words, lead, list } */
export function camWater(meas, names = []) {
    const nm = names.map(n => norm(n).slice(0, 4)).filter(n => n.length >= 3);
    const list = [];
    let lead = 0, leading = true, words = 0;
    meas.sents.forEach((s) => {
        let w1 = 0, w2 = 0, pers = 0;
        if (!s.sp) for (const w of s.toks) { if (inGroups(w, W1)) w1++; else if (inGroups(w, W2)) w2++; if (personHit(w, nm)) pers++; }
        const amb = !s.sp && (w1 >= 2 || (w1 >= 1 && ((w2 >= 1 && pers <= 1) || pers === 0)) || (w2 >= 2 && pers === 0));
        if (amb) { list.push(s.t); words += s.w; }
        if (leading) { if (amb) lead++; else leading = false; }
    });
    return { n: list.length, of: meas.sents.length, words, lead, list };
}

/** Сколько слов в ответе о детали: предложения с ключом и следующее за ним в том же абзаце. { words, first, n } */
export function camZone(meas, keys) {
    const forms = arr(keys).flatMap(k => String(k).split('|')).filter(Boolean);
    if (!forms.length) return { words: 0, first: null, n: 0 };
    const hit = new Set();
    let first = -1;
    meas.sents.forEach((s, j) => {
        if (!s.toks.some(w => forms.some(f => fits(w, f)))) return;
        hit.add(j);
        if (first < 0) first = j;
        const nx = meas.sents[j + 1];
        if (nx && nx.p === s.p) hit.add(j + 1);
    });
    let words = 0;
    for (const j of hit) words += meas.sents[j].w;
    return { words, first: first < 0 ? null : first / Math.max(1, meas.sents.length), n: hit.size };
}

/** Сколько слов о детали — минимум, ниже которого это «по верхам». */
export const NEED = { brief: 8, normal: 18, detailed: 30, max: 45 };

/** Объём под режим от обычного у этого персонажа (usual — слов). hi — верх нормы пресета (1.9, len.js): «Подробно» и
 *  «Максимум» должны быть длиннее неё, а не упираться в прежние 3000. */
export function limitsOf(depth, usual, hi = 3500) {
    hi = clamp(Number(hi) || 3500, 1200, 8000);
    const u = clamp(Number(usual) || 900, 250, round(hi * 1.05));
    if (depth === 'brief') { const target = clamp(round(u * 0.22, 10), 120, 380); return { target, max: round(target * 1.7, 10), usual: u }; }
    if (depth === 'detailed') return { target: clamp(round(u * 1.45), 600, round(hi * 1.2)), min: clamp(round(u * 0.95), 450, round(hi * 0.92)), usual: u };
    if (depth === 'max') return { target: clamp(round(u * 1.9), 900, round(hi * 1.4)), min: clamp(round(u * 1.3), 700, round(hi * 1.05)), usual: u };
    return { usual: u };
}

/**
 * Проверка ответа кодом. o: { depth, beats (только проверяемые: с ключами), lim, check: { beat, skim, water, len }, names }.
 * → { ok, fails: [...], m: { words, paras, sents, water, beats: [{ s, what, z, first, need }] }, short }
 */
export function camCheckCore(mes, o = {}) {
    const depth = DEPTH_IDS.includes(o.depth) ? o.depth : 'normal';
    const chk = { beat: true, skim: true, water: true, len: true, ...(o.check || {}) };
    const meas = camMeasure(camProse(mes));
    const water = camWater(meas, arr(o.names));
    const need = NEED[depth];
    const fails = [];
    const beats = arr(o.beats).filter(b => formsOf(b).length).map(b => ({ s: b.s, what: b.what, need, ...(({ words, first }) => ({ z: words, first }))(camZone(meas, b.keys)) }));
    for (const b of beats) {
        if (b.z === 0 && chk.beat) fails.push({ id: 'beat', s: b.s, what: b.what, need });
        else if (b.z > 0 && b.z < need && chk.skim) fails.push({ id: 'skim', s: b.s, what: b.what, z: b.z, need });
    }
    if (chk.water) {
        const share = water.n / Math.max(1, water.of);
        const lacking = beats.some(b => b.z < need);
        if (water.lead >= 3) fails.push({ id: 'lead', n: water.lead });
        if ((water.n >= 5 && share >= 0.25) || (lacking && water.words > Math.max(60, 2 * Math.min(...beats.map(b => b.z))) && water.n >= 3)) fails.push({ id: 'water', n: water.n, of: water.of, words: water.words });
    }
    const lim = o.lim || limitsOf(depth, 0);
    if (chk.len && depth === 'brief' && lim.max && meas.words > lim.max) fails.push({ id: 'long', w: meas.words, max: lim.max, target: lim.target });
    if (chk.len && (depth === 'detailed' || depth === 'max') && lim.min && meas.words < lim.min) fails.push({ id: 'short', w: meas.words, min: lim.min, target: lim.target, depth });
    const m = { words: meas.words, paras: meas.paras, sents: meas.sents.length, water: { n: water.n, of: water.of, words: water.words, lead: water.lead }, beats };
    return { ok: !fails.length, fails, m, depth, short: shortOf(fails, depth) };
}

const pl = (n, one, few, many) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many}`;
const W = (n) => pl(n, 'слово', 'слова', 'слов');
function shortOf(fails, depth) {
    return fails.map(f => {
        if (f.id === 'beat') return `«${clip(f.what, 28)}» не раскрыто`;
        if (f.id === 'skim') return `«${clip(f.what, 28)}» по верхам (${f.z} сл.)`;
        if (f.id === 'water') return `вода ${f.n}/${f.of}`;
        if (f.id === 'lead') return 'начал с погоды';
        if (f.id === 'short') return `${f.w} сл. при «${depthOf(depth).l}» (нужно ${f.min}+)`;
        if (f.id === 'long') return `${f.w} сл. при «Хлёстко» (до ${f.max})`;
        return f.id;
    }).join(' · ');
}

// ───────────── что уходит модели ─────────────

/** Заметка в конец промпта. beats — уже отобранные; lim — объём режима; U — её имя; S — кто отвечает. */
export function camNoteText({ beats = [], depth = 'normal', lim = {}, U = 'игрок', S = '', check = true, auto = true } = {}) {
    const d = depthOf(depth);
    const out = [depth !== 'normal' ? '[🎥 Камера — крупный план и глубина этого ответа (главнее общих правил объёма выше):' : '[🎥 Камера — крупный план этого ответа:'];
    if (beats.length) {
        out.push(`Крупно — то, куда сейчас направлено внимание ${U}: покажи это подробно, медленно и раньше фона, а не мимоходом:`);
        for (const b of beats) out.push(`• ${SENSE[b.s]?.ico || '•'} ${b.s === 'слова' ? `слова ${U}` : b.s} — «${b.what}»: ${depth === 'brief' && b.s === 'слова' ? 'ответить на них живо — словом, жестом, взглядом, без пересказа' : howOf(b.s, S)}${b.to ? ` (это о ${b.to})` : ''}.`);
    }
    out.push(`Главное в ответе — ${beats.length ? 'эти моменты, ' : ''}реплики, жесты и чувства между ними: проживи их слоями (жест → тело → мысль → голос), не пробегай по верхам и не пересказывай. Погода, город, соседи, обстановка — фон: штрихом, к месту; не вместо главного и не в начале.`);
    if (depth === 'brief') out.push(`Глубина — «${d.l}»: около ${lim.target} слов (не больше ${lim.max}), 2–6 абзацев — реплики, жест, реакция; описания — по штриху, без воды.`);
    if (depth === 'detailed') out.push(`Глубина — «${d.l}»: около ${lim.target} слов (не меньше ${lim.min}); каждый момент развернуть — тело, мысли, паузы, детали; время не перескакивает, событий ради длины не добавлять.`);
    if (depth === 'max') out.push(`Глубина — «${d.l}»: кинематографичная проза, около ${lim.target} слов (не меньше ${lim.min}); замедли время — свет, звук, фактура, каждое движение и каждая мысль; одна сцена, без перескоков.`);
    if (check) out.push(`Это проверит код: деталь не раскрыта, по верхам, вода вместо главного или объём не по режиму — ${auto ? 'ответ вернут на переписку' : 'это будет видно под ответом'}.`);
    out[out.length - 1] += ']';
    return out.join('\n');
}

/** Строгое замечание для переписки (уходит «по замечанию»: тот же ответ, исправленный). */
export function camRemarkText(v, { U = 'игрок', S = '', lim = {} } = {}) {
    const out = ['Проверка кодом («🎥 Камера») — ответ не прошёл:'];
    for (const f of v.fails) {
        const lab = f.s === 'слова' ? `слова ${U}` : f.s;
        if (f.id === 'beat') out.push(`— «${f.what}» (${lab}): в ответе этого нет. Покажи крупным планом — ${howOf(f.s, S)}; раньше фона, хотя бы два-три предложения.`);
        if (f.id === 'skim') out.push(`— «${f.what}» (${lab}): по верхам — всего ${W(f.z)}. Проживи этот момент медленно, слоями — ${howOf(f.s, S)}; хотя бы ~${Math.max(f.need * 2, 30)} слов.`);
        if (f.id === 'water') out.push(`— вода: ${f.n} из ${pl(f.of, 'предложения', 'предложений', 'предложений')} — погода и обстановка. Оставь их штрихом между делом; место — главному.`);
        if (f.id === 'lead') out.push(`— ответ начинается с погоды и обстановки (${pl(f.n, 'предложение', 'предложения', 'предложений')} подряд): начни с главного, фон — штрихом позже.`);
        if (f.id === 'short') out.push(`— объём: ${W(f.w)} при режиме «${depthOf(f.depth).l}» — нужно не меньше ${f.min} (около ${f.target}). Разверни каждый момент — тело, мысли, паузы, детали; новых событий ради длины не добавляй.`);
        if (f.id === 'long') out.push(`— объём: ${W(f.w)} при режиме «Хлёстко» — сократи до ~${f.target || lim.target || 300}: реплики, жест, реакция; описания — штрихом.`);
    }
    out.push('Перепиши этот ответ: удачное (события, реплики, детали) сохрани, исправь только это.');
    return out.join('\n');
}

// ───────────── её пост: крупные планы ─────────────

function recOf(u) {
    const key = keyOf(u);
    if (!key) return null;
    const P = M().posts;
    if (!P[key]) {
        P[key] = { code: camBeats(A.chatArr()[u]?.mes || ''), off: [], own: [], at: Date.now() };
        const keys = Object.keys(P).sort((a, b) => parseInt(a) - parseInt(b));
        for (const k of keys.slice(0, Math.max(0, keys.length - 30))) delete P[k];
    }
    const r = P[key];
    if (!Array.isArray(r.off)) r.off = [];
    if (!Array.isArray(r.own)) r.own = [];
    return r;
}

/** Крупные планы для ответа на пост u: её свои → уточнённые «Не пропусти» → код (без уточнения — все, с ним — только сильные). */
export function beatsFor(u, who = '') {
    const r = recOf(u);
    if (!r) return [];
    let list = [];
    if (Array.isArray(r.ai)) {
        list = [...r.ai];
        for (const b of arr(r.code)) if (b.strong && !list.some(x => overlap(x, b))) list.push(b);
    } else list = [...arr(r.code)];
    list = [...r.own, ...list.filter(b => !r.own.some(x => overlap(x, b)))].filter(b => !r.off.includes(sigOf(b)));
    // адресовано другому персонажу — не этому ходу
    if (who) list = list.filter(b => !b.to || A.sameName(A.canonName(b.to), who) || A.sameName(A.canonName(b.to), userName()));
    return list.slice(0, 4);
}
/** Какие из них проверяет код: с ключами; не «слова» и не «чутьё»; код без уточнения — только сильные. */
export const enforced = (list) => arr(list).filter(b => formsOf(b).length && !['слова', 'чутьё', 'чувство'].includes(b.s) && (b.src !== 'code' || b.strong));

const CAM_JOIN = (U) => `
Ещё camera — «камера» следующего ответа: 1–3 момента поста ${U}, которые ответ должен показать крупным планом, медленно и подробно, а не мимоходом и не по верхам. Читай пост целиком: чаще всего это конец её хода, но бери и середину, если там деталь осталась открытой (посмотрела, прислушалась, коснулась — а что там, в её посте не сказано). Что именно: куда сейчас направлено её внимание и через какое чувство — что она разглядывает, слушает, нюхает, пробует, ощупывает (ответ раскрывает, что именно она видит, слышит, чует); её прикосновения и жесты к другому персонажу (ответ — что он при этом чувствует телом); её главные слова, признание или просьба (ответ сперва проживает, что они с ним сделали). Только то, что оставлено ответу: не то, что она уже сама подробно описала, не её мысли (их никто не знает) и не режиссура в /…/, ((…)), [OOC]. Поле "camera":[{"sense":"взгляд|слух|касание|запах|вкус|чутьё|жест|слова|чувство","what":"что именно — 3–10 слов, как в посте","keys":["2–5 слов, по которым видно, что ответ об этом: сам предмет, часть тела, звук и их синонимы — в начальной форме; для «слова» и «чувство» — пусто"],"to":"кому это — имя, или пусто"}] или "camera":[].`;

/** Присоединиться к разбору её поста («Не пропусти»): { system, input, tokens, take(j) } или null. */
export function cameraJoin(u) {
    try {
        if (!camOn() || !A.hasChat() || u < 0) return null;
        const r = recOf(u);
        if (!r || Array.isArray(r.ai)) return null;
        const cm = A.chatMeta();
        const key = keyOf(u);
        let taken = false;
        const seen = arr(r.code).filter(b => b.s !== 'слова');
        return {
            system: CAM_JOIN(userShort()),
            input: seen.length ? `Камера кода (по глаголам в конце поста) видит: ${seen.map(b => `${b.s} — «${b.what}»`).join('; ')} — сверь, поправь, дополни.` : '',
            tokens: 260,
            take: (j) => {
                if (taken || A.chatMeta() !== cm) return;
                taken = true;
                if (!j || !Array.isArray(j.camera)) return;
                const rec = M().posts[key];
                if (!rec) return;
                rec.ai = j.camera.slice(0, 3).map(x => {
                    const s = SENSE_IDS.includes(str(x?.sense)) ? str(x.sense) : 'своё';
                    const words = arr(x?.keys).map(v => str(v)).filter(Boolean).join(' ');
                    const { keys } = keysOf(words, true);
                    return { s, what: clip(str(x?.what), 90), keys: ['слова', 'чувство'].includes(s) ? [] : keys.slice(0, 5), to: str(x?.to).slice(0, 40), src: 'ai', strong: true };
                }).filter(b => b.what);
                A.saveMeta();
                try { paintCamBar(); } catch { /* */ }
            },
        };
    } catch (e) { console.warn('[Life] камера: разбор', e); return null; }
}

/** Слов прозы в посте (с памятью: длинные посты с плашками не разбирать заново на каждой отрисовке). */
const wordsMemo = new Map();
export function wordsOf(mes) {
    const t = String(mes || '');
    const k = `${t.length}:${A.hash(t)}`;
    if (wordsMemo.has(k)) return wordsMemo.get(k);
    const w = camMeasure(camProse(t)).words;
    if (wordsMemo.size > 300) wordsMemo.clear();
    wordsMemo.set(k, w);
    return w;
}

/** Обычный объём ответов этого персонажа: медиана слов прозы последних ответов, написанных в «Обычно». */
const usualCache = { k: '', v: 0, n: 0 };
export function usualFor(who = '') {
    const c = S();
    if (c.base > 0) return { v: c.base, n: 0, own: true };
    const chat = A.chatArr();
    const k = `${chat.length}:${A.hash(chat[chat.length - 1]?.mes || '')}:${who}`;
    if (usualCache.k === k) return { v: usualCache.v, n: usualCache.n };
    const res = M().res;
    const pick = (mine) => {
        const out = [];
        for (let i = chat.length - 1; i >= 0 && out.length < 10; i--) {
            const m = chat[i];
            if (!m || m.is_user || m.is_system || m.extra?.type === 'comment') continue;
            if (mine && who && !A.sameName(A.canonName(m.name || ''), who)) continue;
            const r = res[`${i}:${m.swipe_id ?? 0}`];
            if (r && r.depth && r.depth !== 'normal') continue;
            const w = A.moreBase?.(i) || wordsOf(m.mes);   // 1.8: дописанное кнопкой «⤓ продолжить» — не «обычный объём»
            if (w >= 40) out.push(w);
        }
        return out;
    };
    let list = pick(true);
    if (list.length < 4) list = pick(false);
    const v = list.length >= 4 ? list.sort((a, b) => a - b)[Math.floor(list.length / 2)] : 900;
    Object.assign(usualCache, { k, v, n: list.length >= 4 ? list.length : 0 });
    return { v, n: usualCache.n };
}

/** Заметка «Камеры» в конец промпта; consume — запомнить, что ушло модели (по этому и проверка). */
export function cameraPrompt(type, consume = false) {
    if (!camOn() || !A.hasChat() || ['quiet', 'impersonate', 'continue'].includes(type)) return '';
    const who = speakerNow();
    const u = userIndexFor(type);
    const beats = u >= 0 ? beatsFor(u, who) : [];
    const depth = depthNow();
    const lim = limitsOf(depth, usualFor(who).v, lenNorm().hi);
    const c = S();
    const text = camNoteText({ beats, depth, lim, U: userShort(), S: who ? A.shortName(who) : '', check: Object.values(c.check).some(Boolean), auto: c.auto !== false });
    if (consume) {
        M().sent = { u, key: u >= 0 ? keyOf(u) : '', who, depth, lim, beats: enforced(beats), at: Date.now() };
        A.saveMeta();
    }
    return text;
}

// ───────────── после ответа ─────────────

/** Её пост прямо перед ответом i (между ними — только служебное), иначе −1. */
function userBefore(i) {
    const chat = A.chatArr();
    for (let j = i - 1; j >= 0; j--) {
        const m = chat[j];
        if (!m || m.is_system || m.extra?.type === 'comment') continue;
        return m.is_user ? j : -1;
    }
    return -1;
}

function namesNow(m) {
    const out = [userShort(), A.shortName(A.canonName(m?.name || '') || '')];
    try { for (const n of A.castNames?.() || []) out.push(A.shortName(n)); } catch { /* */ }
    return out.filter(Boolean);
}

/**
 * Проверить ответ i тем, что ушло модели на этот ответ. → { ok, fails, m, short, remark } или null (нечего проверять).
 * Запись — в chatMetadata (под ответом — строка камеры).
 */
export function camVerdict(i, type = 'normal') {
    if (!camOn() || !A.hasChat() || ['continue', 'impersonate', 'quiet'].includes(type)) return null;
    const c = S();
    if (!Object.values(c.check).some(Boolean)) return null;
    const chat = A.chatArr();
    const m = chat[i];
    if (!m || m.is_user || m.is_system) return null;
    const sent = M().sent;
    if (!sent || Date.now() - (sent.at || 0) > 30 * 60e3) return null;
    const u = userBefore(i);
    if (u >= 0 ? sent.u !== u || sent.key !== keyOf(u) : sent.u !== -1) return null;   // ответ не на то, что видела камера
    if (sent.who && m.name && !A.sameName(A.canonName(m.name), sent.who)) return null;   // в группе — ответ другого
    const v = camCheckCore(m.mes, { depth: sent.depth, beats: sent.beats, lim: sent.lim, check: c.check, names: namesNow(m) });
    v.remark = camRemarkText(v, { U: userShort(), S: A.shortName(A.canonName(m.name || '') || ''), lim: sent.lim });
    const R = M().res;
    R[varKey(i)] = { ok: v.ok, fails: v.fails, m: v.m, depth: v.depth, short: v.short, remark: v.remark, lim: sent.lim, at: Date.now() };
    const keys = Object.keys(R).sort((a, b) => parseInt(a) - parseInt(b));
    for (const k of keys.slice(0, Math.max(0, keys.length - 40))) delete R[k];
    A.saveMeta();
    return v;
}
/** 1.8: ответ дописан («⤓ Продолжить») или продолжение убрано — проверить заново целиком; «слишком длинно» — не про него. */
export function camAgain(i) {
    const r = camOn() && A.hasChat() ? resOf(i) : null;
    const m = A.chatArr()[i];
    if (!r || !m) return;
    const u = userBefore(i), sent = M().sent;
    const same = !!sent && (u >= 0 ? sent.u === u && sent.key === keyOf(u) : sent.u === -1);
    const v = camCheckCore(m.mes, { depth: r.depth, beats: same ? sent.beats : [], lim: r.lim, check: S().check, names: namesNow(m) });
    if (!same) v.fails.push(...arr(r.fails).filter(f => f.id === 'beat' || f.id === 'skim'));
    if (A.moreBase?.(i)) v.fails = v.fails.filter(f => f.id !== 'long');
    const ok = !v.fails.length;
    M().res[varKey(i)] = { ...r, ok, fails: v.fails, m: { ...v.m, beats: same ? v.m.beats : arr(r.m?.beats) }, short: shortOf(v.fails, r.depth), remark: ok ? '' : camRemarkText(v, { U: userShort(), S: A.shortName(A.canonName(m.name || '') || ''), lim: r.lim || {} }), at: Date.now() };
    A.saveMeta();
}
/** Этот вариант отправлен на переписку сам. */
export function camMarkAuto(i) { const r = M().res[varKey(i)]; if (r) { r.auto = true; A.saveMeta(); } }

/** Пост отправлен: свои крупные планы из строки — к нему; живой черновик — сброс. */
function camSent(id) {
    if (!camOn() || !A.hasChat()) return;
    const m = A.chatArr()[id];
    if (!m?.is_user) return;
    const r = recOf(id);
    const pend = M().pend;
    if (r && pend.length) { for (const b of pend) if (!r.own.some(x => overlap(x, b))) r.own.push(b); M().pend = []; A.saveMeta(); }
    draft = [];
    setTimeout(() => { try { paintCamBar(); } catch { /* */ } }, 150);
}

function draftSoon() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
        try {
            const v = document.getElementById('send_textarea')?.value || '';
            draft = v.trim().length > 20 && camOn() ? camBeats(v) : [];
            paintCamBar();
        } catch { /* */ }
    }, 450);
}

/** Чей сейчас ход: пост, на который ответит свайп (последний ответ — на её пост) или последний её пост без ответа. */
function turnPost() {
    const chat = A.chatArr();
    const last = chat.length - 1;
    if (last < 0) return -1;
    if (chat[last]?.is_user) return last;
    return userBefore(last);
}

function ownBeat(text) {
    const what = clip(text, 90);
    const { keys } = keysOf(what, true);
    return { s: 'своё', what, keys, src: 'own', strong: true };
}

// ───────────── строка над полем ввода ─────────────

function barState() {
    const ta = (() => { try { return document.getElementById('send_textarea')?.value || ''; } catch { return ''; } })();
    if (ta.trim().length > 20) return { kind: 'draft', beats: [...M().pend, ...draft].slice(0, 4), u: -1 };
    const u = turnPost();
    return u >= 0 ? { kind: 'post', beats: beatsFor(u), u, off: recOf(u)?.off || [] } : { kind: 'none', beats: [...M().pend], u: -1 };
}
const beatChip = (b) => `${SENSE[b.s]?.ico || '•'} ${esc(clip(b.what, 26))}`;
/** Коротко для пилюли: слово из её поста, по которому ищем («шраму», «кольцо»), или начало реплики. */
function shortOfBeat(b) {
    if (b.s === 'слова') return clip(`«${b.what}»`, 16);
    const forms = formsOf(b);
    const hit = (String(b.what || '').match(WORD) || []).find(w => forms.some(f => fits(norm(w), f)));
    return clip(hit || b.what, 16);
}

/** Строка «🎥» — внутри строки пожелания Вкуса (одной строкой с ней), а если её нет — своя. */
export function paintCamBar() {
    let form = null;
    try { form = document.getElementById('form_sheld'); } catch { return; }
    if (!form) return;
    const ooc = document.getElementById('lf-ooc');
    let solo = document.getElementById('lf-cam-solo');
    let pill = document.getElementById('lf-cam-pill');
    let body = document.getElementById('lf-cam-body');
    if (!camOn() || !A.hasChat?.() || S().bar === false) {
        pill?.remove(); body?.remove(); solo?.remove();
        // строка пожелания — как была: её пилюля обратно из общей строки
        const top = ooc?.querySelector(':scope > .lf-cam-top');
        if (top) { const op = top.querySelector('.lf-ooc-pill'); if (op) ooc.prepend(op); top.remove(); }
        return;
    }
    if (ooc && solo) { solo.remove(); solo = null; }
    let host = ooc || solo;
    if (!host) { host = document.createElement('div'); host.id = 'lf-cam-solo'; form.prepend(host); }
    // верхняя строка: пожелание «Вкуса» и камера — рядом, одной строкой (место над клавиатурой не съедаем)
    let top = host.querySelector(':scope > .lf-cam-top');
    if (!top) { top = document.createElement('div'); top.className = 'lf-cam-top'; host.prepend(top); }
    const op = host.querySelector(':scope > .lf-ooc-pill');
    if (op) top.prepend(op);
    if (!pill || pill.parentElement !== top) {
        pill?.remove();
        pill = document.createElement('button');
        pill.type = 'button';
        pill.id = 'lf-cam-pill';
        pill.title = 'Камера: крупный план и глубина следующего ответа';
        top.append(pill);
        wire(pill);
    }
    if (!body || body.parentElement !== host) { body?.remove(); body = document.createElement('div'); body.id = 'lf-cam-body'; host.append(body); wire(body); }
    const st = barState();
    const d = depthOf(depthNow());
    const label = `🎥 ${d.l}${st.beats.length ? ` · ${st.beats.slice(0, 2).map(b => `${SENSE[b.s]?.ico || '•'} ${shortOfBeat(b)}`).join(' · ')}` : ''}`;
    if (pill.textContent !== label) pill.textContent = label;
    pill.classList.toggle('on', d.id !== 'normal' || st.beats.length > 0);
    body.classList.toggle('open', barOpen);
    host.classList.toggle('lf-cam-open', barOpen);
    if (!barOpen) { if (body.innerHTML) body.innerHTML = ''; return; }
    const lim = limitsOf(d.id, usualFor(speakerNow()).v, lenNorm().hi);
    const hint = d.id === 'brief' ? `~${lim.target} слов, не больше ${lim.max} — ${d.hint}`
        : d.id === 'detailed' || d.id === 'max' ? `~${lim.target} слов, не меньше ${lim.min} (обычно ~${lim.usual}) — ${d.hint}` : d.hint;
    const chips = st.beats.map(b => {
        const sig = sigOf(b);
        if (st.kind === 'post') return `<button type="button" data-cm="x" data-sig="${esc(sig)}" title="${b.src === 'own' ? 'твоё' : b.src === 'ai' ? 'уточнила «Не пропусти»' : 'увидел код'} — тап: не надо">${beatChip(b)} ✕</button>`;
        return `<span class="lf-cam-chip${b.src === 'own' ? ' own' : ''}">${beatChip(b)}</span>`;
    }).join('');
    const offs = st.kind === 'post' ? arr(recOf(st.u)?.code).concat(arr(recOf(st.u)?.ai)).filter(b => st.off.includes(sigOf(b))) : [];
    const html = `<div class="lf-cam-depths">${DEPTHS.map(x => `<button type="button" data-cm="d" data-v="${x.id}" class="${x.id === d.id ? 'on' : ''}">${x.ico} ${x.l}</button>`).join('')}</div>
        <div class="lf-cam-hint">${esc(hint)}</div>
        <div class="lf-cam-beats"><b>${st.kind === 'draft' ? 'код видит:' : 'крупно:'}</b>${chips || '<i>ничего особого — камера просто держит главное, фон штрихом</i>'}${offs.map(b => `<button type="button" class="off" data-cm="x" data-sig="${esc(sigOf(b))}" title="вернуть">${beatChip(b)}</button>`).join('')}<button type="button" data-cm="add" title="своя деталь крупным планом">＋</button></div>
        ${barAdd ? `<div class="lf-cam-add"><input id="lf-cam-in" type="text" placeholder="что показать крупно: шрам на запястье…" autocomplete="off" enterkeyhint="done"><button type="button" data-cm="go">✓</button></div>` : ''}
        <div class="lf-cam-foot"><button type="button" data-cm="auto" class="${S().auto !== false ? 'on' : ''}">${S().auto !== false ? '◉' : '○'} не прошёл проверку — переписать</button></div>`;
    const sig = A.hash(html);
    if (body.dataset.sig !== sig && !body.contains(document.activeElement)) { body.innerHTML = html; body.dataset.sig = sig; }
}

function wire(el) {
    el.addEventListener('pointerdown', (ev) => { if (ev.target.closest('button')) ev.preventDefault(); });   // клавиатура не прячется
    el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.id === 'lf-cam-in') { ev.preventDefault(); barGo(); } });
    el.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        ev.preventDefault(); ev.stopPropagation();
        if (b.id === 'lf-cam-pill') { barOpen = !barOpen; barAdd = false; paintCamBar(); return; }
        const act = b.dataset.cm;
        if (act === 'd') { M().depth = b.dataset.v; A.saveMeta(); A.updatePrompt?.(); }
        else if (act === 'x') {
            const u = turnPost();
            const r = u >= 0 ? recOf(u) : null;
            if (r) {
                const sig = b.dataset.sig;
                if (r.own.some(x => sigOf(x) === sig)) r.own = r.own.filter(x => sigOf(x) !== sig);
                else if (r.off.includes(sig)) r.off = r.off.filter(x => x !== sig);
                else r.off.push(sig);
                A.saveMeta(); A.updatePrompt?.();
            }
        } else if (act === 'add') { barAdd = !barAdd; paintCamBar(); setTimeout(() => { try { document.getElementById('lf-cam-in')?.focus(); } catch { /* */ } }, 30); return; }
        else if (act === 'go') { barGo(); return; }
        else if (act === 'auto') { S().auto = S().auto === false; A.saveSettings(); }
        paintCamBar();
    });
}

function barGo() {
    const inp = document.getElementById('lf-cam-in');
    const v = str(inp?.value);
    if (v.length < 3) return;
    const b = ownBeat(v);
    const st = barState();
    if (st.kind === 'post') { const r = recOf(st.u); if (r && !r.own.some(x => overlap(x, b))) r.own.push(b); } else M().pend.push(b);
    A.saveMeta(); A.updatePrompt?.();
    barAdd = false;
    try { inp?.blur(); } catch { /* */ }
    paintCamBar();
}

// ───────────── под ответом ─────────────

const resOf = (i) => M().res[varKey(i)] || null;

/** 1.8: что проверка нашла нераскрытым в этом варианте ответа — для «⤓ Продолжить»: [{ s, what, id: beat | skim }]. */
export function camOpen(i) {
    try { return camOn() && A.hasChat() ? arr(resOf(i)?.fails).filter(f => f.id === 'beat' || f.id === 'skim').map(f => ({ s: f.s, what: f.what, id: f.id })) : []; } catch { return []; }
}

function resParts(r) {
    const out = [];
    for (const b of arr(r.m?.beats)) out.push(`${SENSE[b.s]?.ico || '•'} ${esc(clip(b.what, 22))} — ${b.z} сл.`);
    if (r.m?.water?.of) out.push(`вода ${r.m.water.n}/${r.m.water.of}`);
    if (r.depth && r.depth !== 'normal') out.push(`${depthOf(r.depth).l} ${r.m?.words || 0} сл.`);
    return out;
}

export function paintCam(el, id) {
    const old = el.querySelector(':scope .lf-cam');
    const chat = A.chatArr();
    const m = chat[id];
    const r = camOn() && m && !m.is_user && !m.is_system ? resOf(id) : null;
    if (!r || id < chat.length - 3) { old?.remove(); return; }
    const big = open.has(id);
    let head = '';
    if (r.auto) head = `<span class="lf-cam-line dim">🎥 этот вариант не прошёл (${esc(r.short)}) — переписан свайпом вправо</span>`;
    else if (r.ok || r.dismissed) head = `<button class="lf-cam-line ok" data-act="cam-more" data-mes="${id}">🎥 ✓ ${resParts(r).join(' · ') || 'крупно и в меру'}</button>`;
    else head = `<span class="lf-cam-line warn"><button data-act="cam-more" data-mes="${id}">🎥 ⚠ ${esc(r.short)}</button>${id === chat.length - 1 ? `<button class="main" data-act="cam-re" data-mes="${id}">↻ переписать по замечанию</button>` : ''}<button data-act="cam-okay" data-mes="${id}">так норм</button></span>`;
    const det = big ? `<div class="lf-cam-det">${[
        `слов ${r.m?.words || 0} · абзацев ${r.m?.paras || 0} · предложений ${r.m?.sents || 0}`,
        r.depth && r.depth !== 'normal' ? `режим «${depthOf(r.depth).l}»: ${r.depth === 'brief' ? `до ${r.lim?.max}` : `от ${r.lim?.min}`} слов` : 'режим «Обычно» — объём не проверялся',
        `вода: ${r.m?.water?.n || 0} из ${r.m?.water?.of || 0} предложений (${r.m?.water?.words || 0} слов)${r.m?.water?.lead ? `, с неё начат — ${r.m.water.lead} подряд` : ''}`,
        ...arr(r.m?.beats).map(b => `${SENSE[b.s]?.ico || '•'} «${esc(b.what)}» — ${b.z} слов (нужно ${b.need}+)${b.first != null ? `, впервые — ${b.first < 0.34 ? 'в первой трети' : b.first < 0.67 ? 'в середине' : 'в конце'}` : ''}`),
        r.remark && !r.ok ? `<q>${esc(r.remark)}</q>` : '',
    ].filter(Boolean).map(x => `<div>${x}</div>`).join('')}</div>` : '';
    const html = `<div class="lf-cam lf-own">${head}${det}</div>`;
    const sig = A.hash(html);
    if (old && old.dataset.sig === sig) return;
    old?.remove();
    const host = el.querySelector('.mes_block') || el;
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const node = tmp.firstElementChild;
    node.dataset.sig = sig;
    const anchor = host.querySelector(':scope > .mes_text');
    if (anchor) anchor.after(node); else host.append(node);
}

// ───────────── клики ─────────────

export async function camClick(act, el) {
    if (!act.startsWith('cam-')) return false;
    const i = Number(el.dataset.mes);
    const c = S();
    const done = () => { A.saveSettings(); A.updatePrompt?.(); A.render?.(); try { paintCamBar(); } catch { /* */ } return true; };
    switch (act) {
        case 'cam-more': if (open.has(i)) open.delete(i); else open.add(i); A.paintSoon?.(); return true;
        case 'cam-re': {
            const r = resOf(i);
            if (!r?.remark) return true;
            if (A.genActive?.()) { A.toast('info', 'Модель ещё пишет — дождись конца', '🎥 Камера', { timeOut: 2200 }); return true; }
            if (!A.camRewrite?.(i, r.remark)) A.toast('info', 'Замечание запомнила — свайпни ответ вправо, оно уйдёт в новый вариант', '🎥 Камера', { timeOut: 3500 });
            else A.toast('info', 'Переписываю по замечанию камеры — новым свайпом', '🎥 Камера', { timeOut: 2200 });
            return true;
        }
        case 'cam-okay': {
            const r = resOf(i);
            if (r) { r.dismissed = true; for (const f of arr(r.fails)) c.fp[f.id] = (c.fp[f.id] || 0) + 1; A.saveMeta(); A.saveSettings(); }
            A.paintSoon?.();
            return true;
        }
        // Мир → Вкус → 🎥 Камера
        case 'cam-on': c.on = !c.on; return done();
        case 'cam-auto': c.auto = c.auto === false; return done();
        case 'cam-bar': c.bar = c.bar === false; return done();
        case 'cam-def': if (DEPTH_IDS.includes(el.dataset.v)) c.depth = el.dataset.v; return done();
        case 'cam-here': if (A.hasChat() && DEPTH_IDS.includes(el.dataset.v)) { M().depth = el.dataset.v; A.saveMeta(); } return done();
        case 'cam-chk': if (CHECKS.some(k => k.id === el.dataset.id)) c.check[el.dataset.id] = !c.check[el.dataset.id]; return done();
        case 'cam-base': {
            const v = Number(el.closest('.lf-field')?.querySelector('[data-in="cam-base"]')?.value);
            c.base = Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;
            return done();
        }
    }
    return true;
}

// ───────────── страница: Мир → Вкус → Камера ─────────────

export function camHtml() {
    const c = S();
    const sw = (act, on, label, hint = '') => `<button class="lf-row${on ? ' on' : ''}" data-act="${act}"><span><b>${on ? '◉' : '○'} ${label}</b>${hint ? `<small>${hint}</small>` : ''}</span></button>`;
    const U = esc(userShort());
    const who = A.hasChat?.() ? speakerNow() : '';
    const us = A.hasChat?.() ? usualFor(who) : { v: 0, n: 0 };
    const here = A.hasChat?.() ? depthNow() : c.depth;
    return `${A.sec('🎥 Камера', 'крупный план, глубина и контроль кодом — по мотивам «Эманации»')}
        <div class="lf-hint">Перед ответом код смотрит конец твоего поста — там ты отдаёшь ход: куда смотрит, что слушает, трогает, нюхает, пробует ${U}, её жесты и последние слова. «Не пропусти» тем же запросом читает пост целиком и уточняет — и середину, если там деталь осталась открытой. Модель получает это крупным планом, а погоду и обстановку — фоном, штрихом. После ответа код считает слова и ищет деталь и воду; не прошло — ответ под дымкой переписывается по замечанию (один раз на твой пост), дальше — чип под ответом. Глубина — в строке «🎥» над полем ввода.</div>
        ${sw('cam-on', c.on !== false, 'Камера', 'крупный план и «фон — штрихом» в каждый ответ')}
        ${sw('cam-auto', c.auto !== false, 'Не прошёл проверку — переписать сам', 'тот же ответ, исправленный по замечанию; один раз на твой пост (общий счёт с Контролёром)')}
        ${sw('cam-bar', c.bar !== false, 'Строка «🎥» над полем ввода', 'глубина, что видит код, ＋ своя деталь')}
        ${A.hasChat?.() ? `<div class="lf-field"><label>Глубина в этом чате</label><div class="lf-chips wrap">${DEPTHS.map(d => `<button class="lf-chip${here === d.id ? ' on' : ''}" data-act="cam-here" data-v="${d.id}">${d.ico} ${d.l}</button>`).join('')}</div></div>` : ''}
        <div class="lf-field"><label>Глубина для новых чатов</label><div class="lf-chips wrap">${DEPTHS.map(d => `<button class="lf-chip${c.depth === d.id ? ' on' : ''}" data-act="cam-def" data-v="${d.id}">${d.ico} ${d.l}</button>`).join('')}</div></div>
        <div class="lf-field"><label>Что проверяет код</label><div class="lf-chips wrap">${CHECKS.map(k => `<button class="lf-chip${c.check[k.id] ? ' on' : ''}" data-act="cam-chk" data-id="${k.id}">${esc(k.t)}</button>`).join('')}</div></div>
        <div class="lf-field"><label>Обычный объём</label><div class="lf-hint">${c.base > 0 ? `своя норма — ${c.base} слов` : us.n ? `у ${esc(A.shortName(who) || 'персонажа')} в этом чате — ~${us.v} слов (по ${us.n} последним ответам)` : 'по истории чата (пока мало ответов — 900 слов)'}. От него — «Хлёстко» (~22%), «Подробно» (×1,45) и «Максимум» (×1,9).</div>
            <div class="lf-inline"><input type="number" min="0" step="50" data-in="cam-base" value="${c.base || ''}" placeholder="своя норма, слов (пусто — по истории)"><button class="lf-btn" data-act="cam-base">ок</button></div></div>`;
}
