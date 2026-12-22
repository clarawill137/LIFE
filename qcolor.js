// Цвет реплик (0.88; идеи — Colors у Marinara Engine и Colored dialogue у Vellum Engine, код свой).
// Прямая речь в посте — цветом того, кто говорит. Русский диалог — через тире: «— Тихо, — сказал он. — Держу.»
// Реплика — до «, — » / «. — » перед ремаркой, ремарка — до следующего тире; тире внутри фразы («Я — твой муж»)
// не рвёт. Текст поста не меняется: только оборачиваются куски в <span> на экране (как «Оформление» 0.87).
//
// 0.90 — её решение 29.11: «пусть [Колоризатор] продолжает красить диалоги, чтоб прямая речь отделялась от непрямой,
// но у каждого перса пусть раскраска будет разной. И там древний баг, что в диалоговом абзаце красит весь абзац,
// а не только реплики».
// - Реплики в кавычках тоже наши: «П, — сказал он, — п» / «П», — сказал Стив / Стив сказал: «П». Таверна заворачивает
//   «…» в <q>, а Dialogue Colorizer красит <q> целиком — вместе с ремаркой внутри кавычек. Теперь речь внутри <q> —
//   цветом говорящего, ремарка — обычным цветом текста (span поверх цвета кавычек). Кавычки посреди фразы (названия,
//   «да, мэм» внутри чужой реплики) — как были: их красит Колоризатор или тема.
// - У каждого свой цвет: у карточек и персоны — цвет Колоризатора, если он виден (тема Кабинета его перебивает —
//   тогда тон аватарки); у всех остальных, кто заговорил (Стив, Сэм, Морган…), — свой, подальше от занятых, и он
//   запоминается. Говорящий — первое имя в ремарке; «сказала она» в посте Баки — не Баки: последняя названная
//   женщина в посте, иначе персона. Не понять кого — цвет кавычек темы (речь всё равно отделена).

// 0.97 — «древний баг: красит весь абзац» (её #850 в 14:08): строку-реплику до первого тега заворачивают в <q> (регекс),
// Колоризатор красит q — ремарка и тире выходили его цветом. Теперь q в строке-реплике — цветом текста, всё не-речевое,
// что перекрасила чужая обёртка, — span.lf-qn цветом текста.
// 0.95 — «колорайзер в жопе» (её скрины 29.11, пост #850): «, — » посреди реплики — не всегда ремарка. «…ради спасения
// остальных, — это расчёты Золы и Пирса, я в их бухгалтерии…» — это всё ещё речь, а красилась как слова автора
// (и наоборот). Теперь кусок после «, — » проверяется: ремарка — глагол речи («сказала она», «твёрдо… ответил он»),
// он/она/имя в начале («она сглотнула», «Баки покачал головой»); речь — я/ты/мы раньше глагола и подлежащего
// («это я заметил», «а потом ты…», «имеешь право»), «это/вот/ну…» в начале без глагола прошедшего времени; он/она без
// прошедшего рядом («, — он выдержит, он за этим и приехал» — она про Баки); «, — она…» после ремарки «Он…» в той же
// строке (Тони о дочери). Каждое « — » в обе стороны: тире без запятой — ремарка, только если сразу глагол речи
// («Джимми — прошептала она»); тире-вставки («за запястье — за металлическое запястье, — и удерживая»; «Ты — Джеймс
// Барнс, …, — только что произнёс») не рвут ни ремарку, ни реплику, точка вставку закрывает; «хорошо?— прошептала»
// (знак вплотную) — граница. Прошедшее время — и «шла/смогла/мог/нёс». По её чату: 146 абзацев из 734 разбиты
// правильнее (просмотрены все). Пол ремарки — по он/она и глаголу речи в первых словах («— Нет, — твёрдо, без единой
// трещины в голосе ответил он» — он, хоть и седьмым словом).

let A = null;
export function initQcolor(api) { A = api; }

function cfg() {
    const s = A.settings();
    if (!s.qcolor || typeof s.qcolor !== 'object') s.qcolor = {};
    const c = s.qcolor;
    if (c.on === undefined) c.on = true;
    if (!c.map || typeof c.map !== 'object') c.map = {};      // имя → #hex (своё)
    if (!c.auto || typeof c.auto !== 'object') c.auto = {};   // имя → { src, h, s } (из аватарки)
    if (!c.gen || typeof c.gen !== 'object') c.gen = {};      // 0.90: имя → { h, s } (выдан Life, для тех, у кого нет аватарки)
    return c;
}
export const qcolorOn = () => { try { return A.settings().enabled !== false && cfg().on !== false; } catch { return false; } };

// ───────────── реплики — чистые функции ─────────────

const DASH = /^[—–]\s/;

// ───────────── 0.95: ремарка или речь дальше ─────────────
// глаголы речи и того, как сказано (прошедшее время: «сказал», «прошептала», «усмехнулся», «произнёс»)
const SAY = /^(сказа|ответи|отозва|откликну|шепну|шепта|прошепта|зашепта|нашепта|пробормота|бормота|пробурча|бурча|буркну|выдохну|вздохну|объяви|произн[её]с|произнесл|спроси|переспроси|добави|сообщи|простона|протяну|продолжи|призна|повтори|веле|скомандова|заяви|пропе|промурлыка|мурлыкну|всхлипну|хмыкну|фыркну|усмехну|ухмыльну|улыбну|рявкну|отреза|процеди|огрызну|переби|рассмея|засмея|хохотну|прохрипе|хрипе|проговори|выдави|кивну|отчекани|уточни|поправи|напомни|пообеща|предупреди|крикну|заора|окликну|взмоли|выпали|подтверди|согласи|возрази|парирова|съязви|передразни|пискну|прозвуча|заметил|констатирова|подхвати|прерва|нача|закончи|протаратори|прорыча|просипе|прошипе|пролепета|залепета|ляпну|брякну|оборони|броси|поясни|объясни|отрапортова|доложи|завери|встави|выругал|поинтересова|осведоми|хохотал|засопе|запнул|осёкся|осекся|осеклась|сглотну|выплюну|простона|застона|взвыл|взвыла|возмути|изумил|удивил|пожаловал|пошути|поддразни|подначи|ворчал|проворча|заворча|вздохнул|приказа|потребова|попроси|позва|воскликну|выкрикну|закрича|гаркну|промямли|прошелесте|хихикну|подытожи|заключи|резюмирова|отмети|поддакну|вклини|выда|совра|представи|обрати|прокомментирова|припечата|командова|разреши|запротестова|протестова|взвизгну|прохныка|захныка|успокои|утеши|похвали|поблагодари|извини|попроща|поздорова|поприветствова)/;
const SAY_END = /(л|ла|ли|лся|лась|лись|ёс|ес|сла|кся|клась)$/;
const PRON3 = /^(он|она|они|оно)$/;
const PRON12 = /^(я|мы|ты|вы|меня|мне|мной|мною|нас|нам|нами|тебя|тебе|тобой|тобою|вас|вам|вами|мой|моя|мое|мои|моего|моей|моему|моим|моих|твой|твоя|твое|твои|твоего|твоей|твоему|твоим|твоих|наш|наша|наше|наши|нашего|нашей|нашему|нашим|наших|ваш|ваша|ваше|ваши|вашего|вашей|вашему|вашим|ваших|давай|давайте|слышишь|понимаешь|знаешь|видишь|смотри|послушай|пожалуйста)$/;
// 0.95: «ты-формы» глагола и «пусть» — тоже речь («— имеешь право», «— пусть думает, что…»)
const isP12 = (w) => PRON12.test(w) || (w.length >= 5 && /(ешь|ишь|ёшь)(ся)?$/.test(w)) || w === 'пусть';
const OPEN = /^(это|вот|ну|да|нет|так|значит|ведь|потому|только|просто|зато|хотя|ладно|конечно|короче|слушай)$/;
const NOUN_L = /^(стол|пол|угол|зал|ангел|дятел|орел|козел|осел|котел|узел|посол|пепел|вокзал|канал|сигнал|финал|журнал|материал|бал|вал|идеал|генерал|адмирал|капитал|сериал|минерал|интервал|арсенал|скандал|персонал|потенциал|сила|стрела|игла|скала|пила|мгла|зола|смола|пчела|дела|тела|села|крыла|весла|числа|кресла|стекла|мула|скула|акула|начало|тепло|село|число|стекло|кресло|масло|весло|крыло|дело|тело|зло|светло|тепла|пола|угла|стола|зала)$/;
// 0.95: прошедшее время — и «шла/смогла/несли/мог/нёс/умер» (раньше видели только гласную перед «л»: «прошла» мимо)
const PAST_C = /[шгсзкрбпт]л(а|о|и|ась|ось|ись)$/;
const NOUN_C = /^(игла|иглы|мгла|метла|кукла|козла|осла|орла|котла|узла|угла|посла|числа|весла|масла|смысла|русла|ремесла|стекла|дупла|сопла|кресла|тепла|светла|число|масло|стекло|весло|кресло|русло|сопло|дупло|седло|ремесло|помело|тепло|светло|пекло|мысли|ясли|сопли|петли|угли|кегли|сабли)$/;
const PAST_M = /^(мог|смог|помог|изнемог|занемог|лёг|лег|слёг|прилёг|пёк|испёк|нёс|принёс|унёс|внёс|вынес|отнёс|поднёс|донёс|нанёс|вёз|привёз|увёз|рос|вырос|подрос|тёр|вытер|стёр|утёр|запер|отпер|умер|замер|обмер|грёб|берёг|сберёг|стриг|жёг|сжёг|поджёг|сёк|влёк|привлёк|увлёк|отвлёк|полз|пополз|дополз|выполз|заполз|подполз|тряс|затряс|вытряс|спас|лез|полез|влез|вылез|залез|слез|грыз|достиг|постиг|застыл)$/;
const isPast = (w) => (/[аеиоуыэюяё]л(а|о|и|ся|ась|ось|ись)?$/.test(w) && !NOUN_L.test(w)) || (PAST_C.test(w) && !NOUN_C.test(w)) || PAST_M.test(w);
// глагол наст./буд. 3 л. («он выдержит», «она знает») — не ремарка в её прошедшем времени
const NONPAST = /(ет|ёт|ит|ут|ют|ат|ят|ется|ётся|ится|утся|ются|атся|ятся|ешь|ёшь|ишь)$/;
const SKIP_W = /^(не|ни|и|же|ведь|уже|всё|все|ещё|тоже|так|только|просто|точно|правда|наверное|наверняка|сам|сама|сами|это)$/;
const WORDS = /[a-zа-яё]+(?:-[a-zа-яё]+)?/gi;
function wordsOf(t, max = 12) {
    const out = [];
    WORDS.lastIndex = 0;
    let m;
    while ((m = WORDS.exec(t)) && out.length < max) out.push({ w: lowKey(m[0]), at: m.index });
    return out;
}
/** 0.95: кусок после «, — » / «! — » — ремарка (true) или речь дальше (false). names — формы имён (для «Баки покачал…»). */
export function remarkish(seg, names = null, g = '') {
    const t = String(seg || '');
    const ws = wordsOf(t);
    if (!ws.length) return true;
    const first = (pred, max) => { for (let k = 0; k < Math.min(max, ws.length); k++) if (pred(ws[k].w)) return k; return -1; };
    const say = first(w => SAY.test(w) && SAY_END.test(w), 8);
    let p3 = first(w => PRON3.test(w), 6);
    if (names?.length) {
        const hit = firstNamed(t, names);
        if (hit) { const k = ws.findIndex(x => x.at >= hit.at); if (k >= 0 && k < 6 && (p3 < 0 || k < p3)) p3 = k; }
    }
    // я/ты дальше 8-го слова — речь, только если до них нет он/она/его/её («…внутри меня умудрялась тебя выбирать» — речь;
    // «его голос звучал ровно, с тем оттенком я тебя люблю, но…» — ремарка)
    let p12 = first(isP12, 8);
    if (p12 < 0) {
        const far = first(isP12, 12);
        if (far >= 0 && !ws.slice(0, far).some(x => PRON3.test(x.w) || /^(его|её|ее|их)$/.test(x.w))) p12 = far;
    }
    // я/ты/мы раньше глагола речи — речь: в её постах повествование всегда в третьем лице («это я заметил», «а потом ты…»,
    // «Тони всё равно захотел бы тебя убить»)
    if (p12 >= 0 && (say < 0 || p12 < say)) return false;
    if (say >= 0) return true;                                                        // «сказала она», «твёрдо… ответил он»
    // 0.95: «, — » рвёт фразу говорящего, и ремарка там — про него же. «…который нечем закрыть, — и сегодня она
    // расписалась…» после «Он коротко поднял рукав» — это Тони о дочери, речь (g — пол прошлой ремарки абзаца)
    if (g && p3 >= 0 && PRON3.test(ws[p3].w)) {
        const pg = ws[p3].w === 'она' ? 'f' : ws[p3].w === 'он' ? 'm' : '';
        if (pg && pg !== g) return false;
    }
    // он/она/имя в начале — ремарка, если рядом прошедшее время («она сглотнула», «Баки покачал», «улыбнулась Хеди»);
    // «, — он выдержит, он за этим и приехал» — это она про него, речь
    if (p3 >= 0 && p3 < 4) {
        if (ws.slice(Math.max(0, p3 - 2), p3 + 5).some(x => isPast(x.w))) return true;
        let k = p3 + 1;
        while (k < ws.length && SKIP_W.test(ws[k].w)) k++;
        return !(k < ws.length && ws[k].w.length > 3 && NONPAST.test(ws[k].w));
    }
    if (OPEN.test(ws[0].w) && !ws.slice(0, 3).some(x => isPast(x.w))) return false;   // «это расчёты Золы…»
    return true;
}
/** 0.95: сразу за тире без запятой — ремарка, только если глагол речи первым-вторым словом («Джимми — прошептала она»;
 *  «Я — твой муж» — не ремарка). */
export function remarkStrong(seg) {
    // глагол речи первым словом («Джимми — прошептала она») или вторым после наречия («— тихо сказала она»);
    // «Без косточек — Васкез сказала, косточки пережимают…» — пересказ внутри речи, не ремарка
    const ws = wordsOf(String(seg || ''), 3);
    const sayW = (x) => !!x && SAY.test(x.w) && SAY_END.test(x.w);
    return sayW(ws[0]) || (sayW(ws[1]) && /[оеи]$/.test(ws[0].w) && !PRON3.test(ws[0].w) && !isP12(ws[0].w));
}
/** 0.95: после ремарки за «. — » / «, — » — снова речь, если только это не повествование дальше («…ему, что он больше… —
 *  она тоже не знала»): он/она/имя первым словом, прошедшее время рядом, без я/ты. */
export function narrationStrong(seg, names = null) {
    const t = String(seg || '');
    const ws = wordsOf(t, 5);
    if (ws.length < 2) return false;
    let p3 = PRON3.test(ws[0].w);
    if (!p3 && names?.length) { const hit = firstNamed(t, names); p3 = !!hit && hit.at <= ws[0].at; }
    if (ws.slice(0, 4).some(x => PRON12.test(x.w))) return false;
    return p3 ? ws.slice(1, 4).some(x => isPast(x.w)) : ws.slice(0, 4).some(x => isPast(x.w));
}
/** 0.95: ремарка-жест без глагола: «— кивок в сторону Барнса, —», «— снова пауза, —». */
const GESTURE = /^(кивок|кивком|пауза|паузу|жест|жестом|взгляд|взглядом|вздох|смешок|ухмылка|усмешка|улыбка|улыбкой|смех|хмык|молчание|тишина)$/;
export function gesture(seg) {
    return wordsOf(String(seg || ''), 3).some(x => GESTURE.test(x.w));
}
/** 0.95: явная речь — я/ты/мы и свои/твои в первых словах или «ну/да/ладно…» первым словом без прошедшего рядом. */
export function speechy(seg) {
    const ws = wordsOf(String(seg || ''), 8);
    if (!ws.length) return false;
    if (ws.some(x => PRON12.test(x.w))) return true;
    return OPEN.test(ws[0].w) && !ws.slice(0, 3).some(x => isPast(x.w));
}
/** Где кончается кусок, начатый с from: до следующего « — » (или конца строки). */
function segEnd(t, from) {
    const r = /[,.!?…:;»"”][—–]\s|\S\s[—–]\s/g;
    r.lastIndex = from;
    const m = r.exec(t);
    return m ? m.index + 1 : t.length;
}
/** Куски строки-реплики: [{ from, to, speech }] по позициям в строке (строка начинается с «— »).
 *  0.95: names — формы имён (необязательно); каждое « — » проверяется: из речи в ремарку — только если дальше слова автора
 *  (после запятой/точки — remarkish, без знака — remarkStrong), из ремарки в речь — если это не повествование дальше. */
export function speechParts(line, names = null) {
    const t = String(line || '');
    if (!DASH.test(t)) return [];
    const out = [];
    let speech = true;
    let from = t.match(/^[—–]\s+/)[0].length;
    // 0.95: и «Тебе хорошо?— прошептала она» (знак вплотную к тире)
    const re = /([,.!?…:;»"”])[—–]\s|(\S)\s[—–]\s/g;
    re.lastIndex = from;
    let m;
    let open = -1;   // где открылась тире-вставка без запятой («…не прекращались — медленные, круговые, глубокие, — и каждое…»)
    let g = '';      // пол последней ремарки абзаца
    while ((m = re.exec(t))) {
        const pre = m[1] || m[2];
        // знак перед тире: запятая, точка, !?…:; — или кавычки после конца фразы («…Джеймс.» — Он усмехнулся);
        // «Звёздные войны» — у вас… (кавычки без знака) — как слово (0.90: из её чата — 24 таких против 1 опечатки)
        const punct = /[,.!?…:;]/.test(pre) || (/[»"”]/.test(pre) && /[.!?…]/.test(t[m.index - 1] || ''));
        const after = m.index + m[0].length;
        const seg = t.slice(after, segEnd(t, after));
        // из ремарки в речь — всегда, кроме повествования дальше со строчной после «…»/«.» («…больше… — она тоже не знала»);
        // «. — Он выбрал жизнь…» с заглавной и «, — двоих кормишь» после запятой — это снова речь
        let flip;
        // вставка жива, только если с её открытия не кончилось предложение («Потом — витамины и обед. … И потом, — она обернулась»)
        const inset = open >= 0 && pre === ',' && !/[.!?…]/.test(t.slice(open, m.index));
        if (!punct) {
            // тире без знака: в речи — ремарка, только если глагол речи сразу («Джимми — прошептала она»);
            // иначе это тире внутри фразы, и следующее «, — » может его закрыть
            flip = speech && remarkStrong(seg);
            if (!flip) { open = after; continue; }
        } else if (inset) {
            // «, — » закрывает вставку. В речи — ремарка, только если там сразу автор: глагол речи, «он кивнул», «кивок…»
            // («Ты — Джеймс Барнс, …, — только что произнёс…» и «…это — прошептать мне это на ухо, — а потом…» — речь;
            // «лимонный — он, — кивок в сторону Барнса, — выбирал» — ремарка). В ремарке — речь, только если там я/ты/мы или «ну/да/ладно…» («…изменился — стал мягче, — насчёт твоих двух
            // желаний»), иначе повествование дальше («…за запястье — за металлическое, — и удерживая»)
            flip = speech ? (remarkStrong(seg) || narrationStrong(seg, names) || gesture(seg)) : speechy(seg);
        } else {
            flip = speech ? remarkish(seg, names, pre === ',' ? g : '') : !(pre !== ',' && /^\s*[а-яё]/.test(seg) && narrationStrong(seg, names));
        }
        open = -1;
        if (!flip) continue;
        const end = m.index + 1;
        if (end > from) out.push({ from, to: end, speech });
        from = after;
        speech = !speech;
        if (!speech) g = remarkGender(seg) || g;
    }
    if (from < t.length) out.push({ from, to: t.length, speech });
    return out.filter(p => t.slice(p.from, p.to).trim());
}

/** 0.90: куски цитаты «П, — а, — п» (строка — с кавычками): [{ from, to, speech }] без дыр — тире у ремарки,
 *  кавычки у речи. Внутри <q> цвет кавычек виден везде, где нет нашего span, поэтому покрыто всё. */
export function quoteParts(q, names = null) {
    const s = String(q || '');
    if (!s.trim()) return [];
    const out = [];
    let speech = true;
    let from = 0;
    const re = /([,.!?…:;])\s[—–]\s/g;
    const lead = s.match(/^[«"“„]?\s*[—–]\s+/);   // «— Тихо, — сказал он» — тире в начале цитаты не ремарка
    if (lead) re.lastIndex = lead[0].length;
    let m;
    while ((m = re.exec(s))) {
        // 0.95: «П, — это я так, — сказал он» — первое «, — » ещё речь; «…, — она тоже не знала» после ремарки — ещё ремарка
        { const after = m.index + m[0].length; const seg = s.slice(after, segEnd(s, after)); if (speech ? !remarkish(seg, names) : (m[1] !== ',' && /^\s*[а-яё]/.test(seg) && narrationStrong(seg, names))) continue; }
        const cut = speech ? m.index + m[1].length : m.index + m[0].length;
        if (cut > from) out.push({ from, to: cut, speech });
        from = cut;
        speech = !speech;
    }
    if (from < s.length) out.push({ from, to: s.length, speech });
    return out.filter(p => s.slice(p.from, p.to).trim());
}
/** 0.90: кавычки в строке — реплика или нет. 'start' — с начала строки, 'colon' — после двоеточия («сказал: «…»»),
 *  'before' — перед ремаркой («…», — сказал / «…!» — крикнул), 'sent' — с начала фразы и сама кончается .!?… ; '' — посреди фразы (название). */
export function speechQuote(flat, from, to) {
    const t = String(flat || '');
    const before = t.slice(0, from), after = t.slice(to), inner = t.slice(from, to);
    if (!before.replace(/[\s—–]/g, '')) return 'start';
    if (/:\s*$/.test(before)) return 'colon';
    // «П», — сказал / «П!» — крикнул; а «в „Уолдорфе“ — и поцеловал» — это тире в повествовании
    if (/^\s*,\s*[—–]\s/.test(after) || (/[!?…][»"”“]?\s*$/.test(inner) && /^\s*[—–]\s/.test(after))) return 'before';
    if (/[.!?…]\s*$/.test(before) && /[.!?…][»"”“]?\s*$/.test(inner)) return 'sent';
    return '';
}

const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lowKey = (s) => String(s).toLowerCase().replace(/ё/g, 'е');
/** Один regex на все формы всех имён (длинные — первыми) + кто за какой формой: на айфоне — один проход на ремарку. */
const idxMemo = new WeakMap();
function nameIndex(names) {
    let ix = idxMemo.get(names);
    if (ix) return ix;
    const by = new Map();
    names.forEach((n, order) => {
        for (const f of new Set([n.full, ...(n.forms || [])].filter(x => x && x.length >= 2))) {
            const k = lowKey(f);
            if (!by.has(k)) by.set(k, []);
            if (!by.get(k).some(x => x.full === n.full)) by.get(k).push({ full: n.full, order });
        }
    });
    const alts = [...by.keys()].sort((a, b) => b.length - a.length).map(escRe);
    ix = { by, re: alts.length ? new RegExp(`(?<![а-яёa-z])(${alts.join('|')})(?![а-яёa-z])`, 'giu') : null };
    idxMemo.set(names, ix);
    return ix;
}
/** Кто назван в тексте ремарки раньше всех (в именительном, с границами слова): { name, at } или null.
 *  g — пол ремарки: у общей формы (фамилия «Старк») — тот, кто с ним сходится. */
export function firstNamed(rem, names, g = '') {
    const t = String(rem || '');
    if (!t.trim() || !names?.length) return null;
    const ix = nameIndex(names);
    if (!ix.re) return null;
    ix.re.lastIndex = 0;
    const m = ix.re.exec(lowKey(t));
    if (!m) return null;
    const cands = ix.by.get(m[1]) || [];
    const pick = [...cands].sort((a, b) => ((g && genderOf(b.full) === g) - (g && genderOf(a.full) === g)) || a.order - b.order)[0];
    return pick ? { name: pick.full, at: m.index } : null;
}
/** 0.90: все, кто назван в тексте, по порядку: [{ name, at }] (у общей формы — первый по списку). */
export function allNamed(text, names) {
    const t = String(text || '');
    if (!t.trim() || !names?.length) return [];
    const ix = nameIndex(names);
    if (!ix.re) return [];
    const out = [];
    ix.re.lastIndex = 0;
    const low = lowKey(t);
    let m;
    while ((m = ix.re.exec(low))) { const c = ix.by.get(m[1]) || []; for (const x of c) out.push({ name: x.full, at: m.index }); }
    return out;
}
/** Кто назван в ремарках строки: имя или ''. */
export function speakerIn(line, names) {
    const t = String(line || '');
    const rem = speechParts(t, names).filter(p => !p.speech).map(p => t.slice(p.from, p.to)).join(' ');
    if (!rem) return '';
    return firstNamed(rem, names)?.name || '';
}
/** 0.90: пол ремарки по первым словам: «сказала она» — 'f', «буркнул он» — 'm', иначе ''. */
export function remarkGender(rem) {
    const words = String(rem || '').match(/[А-Яа-яЁё]+/g) || [];
    if (!words.length) return '';
    const low = words.map(lowKey);
    for (const w of low.slice(0, 3)) { if (w === 'она') return 'f'; if (w === 'он') return 'm'; }
    // 0.95: глагол речи в первых словах («твёрдо, без единой трещины в голосе ответил он») и он/она чуть дальше
    for (const w of low.slice(0, 8)) {
        if (w === 'она') return 'f';
        if (w === 'он') return 'm';
        if (SAY.test(w) && SAY_END.test(w)) return /(ла|лась|сла|клась)$/.test(w) ? 'f' : 'm';
    }
    // глагол — только если ремарка продолжает фразу с маленькой буквы («— сказала она»); «— Металлическая рука
    // поднялась…» — подлежащее не человек, по глаголу не судим
    const w0 = words[0], l0 = low[0];
    if (w0[0] === l0[0] && l0.length > 4) {
        if (/(ла|лась)$/.test(l0)) return 'f';
        if (/(л|лся)$/.test(l0) && !/(лл|ль)$/.test(l0)) return 'm';
    }
    return '';
}
const FEM = /^(хеди|хэди|hedy|наташ|натал|natash|natal|елен|елена|yelen|elen|пеппер|пэппер|pepper|вирджини|virgin|морган|morgan|амар|amara|айрис|iris|габриэл|gabriel|васкез|vasquez|шури|shuri|ванд|wand|мари|maria|уинифред|winifred|джули|julia|кэрол|карол|carol|шэрон|шерон|sharon|пегги|peggy|окойе|okoye|мэй|мей|may|лора|лаур|laura|кейт|kate|джейн|jane|дарси|darcy|хоуп|hope|кэсси|cassie|сара|sara|ава(?![а-яёa-z0-9])|ava\b|ясен|ясь)/i;
const MALE_A = /^(илья|никита|саша|миша|гриша|ваня|петя|коля|дима|леша|костя|фома|кузьма|лука|joshua|luca|nikita|sasha)$/i;
/** Пол по имени: 'f' | 'm' (из Life, если там записан; иначе — по имени). */
const gMemo = { at: 0, map: new Map() };
export function genderOf(name) {
    const n = String(name || '').trim();
    if (!n) return '';
    if (Date.now() - gMemo.at > 2000) { gMemo.at = Date.now(); gMemo.map = new Map(); }
    if (gMemo.map.has(n)) return gMemo.map.get(n);
    const g = genderNow(n);
    gMemo.map.set(n, g);
    return g;
}
function genderNow(n) {
    try { const p = (A?.peopleList?.() || []).find(x => A.sameName(x?.name, n)); if (p?.sex === 'f' || p?.sex === 'm') return p.sex; } catch { /* */ }
    const short = String((A?.shortName?.(n)) || n);
    for (const w of [short, n].map(x => x.split(/\s+/)[0].toLowerCase().replace(/ё/g, 'е'))) {
        if (FEM.test(w)) return 'f';
        if (MALE_A.test(w)) return 'm';
    }
    const w = short.split(/\s+/)[0].toLowerCase();
    return /[ая]$/.test(w) ? 'f' : 'm';
}

/** RGB → HSL (0–1). */
export function hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l];
    const d = mx - mn;
    const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h / 6, s, l];
}
/** Пиксели аватарки (RGBA подряд) → { h, s } главного тона или null (серая). */
export function toneOf(px) {
    const bins = new Array(36).fill(0);
    let n = 0, sat = 0;
    for (let i = 0; i + 3 < px.length; i += 4) {
        if (px[i + 3] < 128) continue;
        const [h, s, l] = hsl(px[i], px[i + 1], px[i + 2]);
        if (s < 0.18 || l < 0.12 || l > 0.9) continue;
        bins[Math.floor(h * 36) % 36] += s;
        n++; sat += s;
    }
    if (n < 6) return null;
    let k = 0;
    for (let i = 1; i < 36; i++) if (bins[i] + bins[(i + 35) % 36] * 0.5 + bins[(i + 1) % 36] * 0.5 > bins[k] + bins[(k + 35) % 36] * 0.5 + bins[(k + 1) % 36] * 0.5) k = i;
    return { h: (k + 0.5) / 36, s: sat / n };
}
/** Тон → читаемый цвет под тему (светлый текст на тёмном — светлее, тёмный на светлом — темнее). */
export function readable(tone, darkTheme) {
    const s = Math.max(0.35, Math.min(darkTheme ? 0.65 : 0.6, tone.s));
    return `hsl(${Math.round(tone.h * 360)}, ${Math.round(s * 100)}%, ${darkTheme ? 74 : 34}%)`;
}
const hd = (a, b) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b));
/** Разнести похожие тона (ближе 28°) — сдвигом на 45°, по порядку имён; pinned — занятые тона, их не двигаем. */
export function spread(tones, pinned = []) {
    const out = [];
    for (const t of tones) {
        let h = t.h;
        const near = (x) => out.some(o => hd(o.h, x) < 28 / 360) || pinned.some(p => hd(p, x) < 28 / 360);
        for (let k = 0; k < 7 && near(h); k++) h = (h + 45 / 360) % 1;
        out.push({ ...t, h });
    }
    return out;
}
/** 0.90: свободный тон — дальше всех от занятых (шаг 5°); seed — с какого места смотреть (у каждого имени своё). */
export function freeHue(taken, seed = 0) {
    let best = 0, bestD = -1;
    for (let k = 0; k < 72; k++) {
        const h = (((k * 5 + seed) % 360) + 360) % 360 / 360;
        const d = taken.length ? Math.min(...taken.map(t => hd(t, h))) : 1;
        if (d > bestD + 1e-9) { bestD = d; best = h; }
    }
    return best;
}
/** CSS-цвет (#hex / rgb() / hsl()) → тон 0–1 или null. */
export function hueOf(css) {
    const v = String(css || '').trim();
    let m = v.match(/^#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/i);
    if (m) {
        const x = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
        const [h, s] = hsl(parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16));
        return s < 0.08 ? null : h;
    }
    m = v.match(/^hsla?\(\s*([\d.]+)/i);
    if (m) return (+m[1] % 360) / 360;
    m = v.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    if (m) { const [h, s] = hsl(+m[1], +m[2], +m[3]); return s < 0.08 ? null : h; }
    return null;
}
const rgbKey = (css) => {
    const v = String(css || '').trim();
    const m = v.match(/^#([0-9a-f]{6})/i);
    if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)).join(',');
    const r = v.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    return r ? [r[1], r[2], r[3]].map(x => Math.round(+x)).join(',') : v;
};
const seedOf = (name) => { let h = 7; for (const ch of String(name)) h = (h * 31 + ch.codePointAt(0)) >>> 0; return h % 360; };

// ───────────── цвета людей ─────────────

const ctxOf = () => A.ctx();
const userName = () => A.canonName(ctxOf().name1) || ctxOf().name1 || '';
function members() {
    const out = [];
    try { for (const n of A.groupMembers?.() || []) if (n) out.push(A.canonName(n) || n); } catch { /* */ }
    try { const n2 = ctxOf().name2; if (n2 && !out.some(x => A.sameName(x, n2))) out.push(A.canonName(n2) || n2); } catch { /* */ }
    const u = userName();
    if (u && !out.some(x => A.sameName(x, u))) out.push(u);
    return out;
}
function avatarImg(name) {
    const u = userName();
    const sel = A.sameName(name, u) ? '#chat .mes[is_user="true"] .avatar img' : `#chat .mes[ch_name="${CSS.escape(name)}"] .avatar img`;
    let img = document.querySelector(sel);
    if (!img && !A.sameName(name, u)) img = [...document.querySelectorAll('#chat .mes .avatar img')].find(x => A.sameName(x.closest('.mes')?.getAttribute('ch_name') || '', name)) || null;
    return img;
}
const waiting = new WeakSet();
function autoTone(name) {
    const c = cfg();
    const img = avatarImg(name);
    const src = img?.getAttribute('src') || '';
    const have = c.auto[name];
    if (have && (!src || have.src === src)) return have.h == null ? null : { h: have.h, s: have.s };
    if (!img) return have?.h != null ? { h: have.h, s: have.s } : null;
    if (!img.complete || !img.naturalWidth) {
        if (!waiting.has(img)) { waiting.add(img); img.addEventListener('load', () => A.paintSoon?.(), { once: true }); }
        return have?.h != null ? { h: have.h, s: have.s } : null;
    }
    let tone = null;
    try {
        const cv = document.createElement('canvas');
        cv.width = 28; cv.height = 28;
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, 28, 28);
        tone = toneOf(g.getImageData(0, 0, 28, 28).data);
    } catch (e) { console.warn('[Life] цвет реплик: аватарка', e); }
    c.auto[name] = tone ? { src, h: tone.h, s: tone.s } : { src, h: null };
    A.saveSettings?.();
    return tone;
}
/** 0.90: цвет Dialogue Colorizer для карточки или персоны — только если он правда виден на экране; иначе ''. */
function dcColor(name) {
    try {
        if (document.body.classList.contains('kab-skin')) return '';   // тема Кабинета красит все кавычки одним цветом поверх него
        const css = ['xdc-chars_style_sheet', 'xdc-personas_style_sheet'].map(id => document.getElementById(id)?.textContent || '').join('\n');
        if (!css.includes('xdc-author_uid')) return '';
        const isUser = A.sameName(name, userName());
        const mes = isUser ? document.querySelector('#chat .mes[is_user="true"][xdc-author_uid]')
            : [...document.querySelectorAll('#chat .mes[xdc-author_uid]')].find(x => x.getAttribute('is_user') !== 'true' && A.sameName(x.getAttribute('ch_name') || '', name));
        let uid = mes?.getAttribute('xdc-author_uid') || '';
        if (!uid && !isUser) { const ch = (ctxOf().characters || []).find(x => x && A.sameName(x.name, name)); if (ch?.avatar) uid = `character|${ch.avatar}`; }
        if (!uid) return '';
        const m = css.match(new RegExp(`\\.mes\\[xdc-author_uid="${escRe(uid)}"\\]\\s*\\.mes_text q\\s*\\{\\s*color:\\s*(#[0-9a-fA-F]{3,8})`));
        if (!m) return '';
        const q = mes?.querySelector('.mes_text q');
        if (q && rgbKey(getComputedStyle(q).color) !== rgbKey(m[1])) return '';   // перебито темой
        return m[1];
    } catch { return ''; }
}
function darkTheme(el) {
    try {
        const m = getComputedStyle(el).color.match(/\d+(\.\d+)?/g);
        if (!m) return true;
        const [r, g, b] = m.map(Number);
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5;
    } catch { return true; }
}
const ownOf = (n) => { const c = cfg(); const k = Object.keys(c.map).find(x => A.sameName(x, n)); return k && c.map[k] ? c.map[k] : ''; };
/** Палитра чата: имя → цвет (своё — как есть, Колоризатора — как есть, из аватарок — разнесённое и читаемое,
 *  выданные Life — из памяти). Проход по чату — одна на всех. src — откуда цвет (для настроек). */
let palMemo = { at: 0, dark: null, pal: null, src: null, forms: null };
function palette(el) {
    // 1.9: сперва память, потом цвет страницы: спросить его после каждой вставки — пересчёт стилей всего чата
    if (palMemo.pal && Date.now() - palMemo.at < 800) return palMemo.pal;
    const dark = darkTheme(el);
    const { pal, src } = paletteNow(dark);
    palMemo = { at: Date.now(), dark, pal, src, forms: null };
    return pal;
}
function paletteNow(dark) {
    const c = cfg();
    const names = members();
    const out = {}, src = {};
    const pinned = [];
    const pin = (n, color, from) => { out[n] = color; src[n] = from; const h = hueOf(color); if (h != null) pinned.push(h); };
    for (const n of names) { const own = ownOf(n); if (own) pin(n, own, 'own'); }
    for (const n of names) if (!out[n]) { const d = dcColor(n); if (d) pin(n, d, 'dc'); }
    const genNames = Object.keys(c.gen).filter(n => c.gen[n]?.h != null && !names.some(x => A.sameName(x, n)));
    for (const n of genNames) { const own = ownOf(n); if (own) pin(n, own, 'own'); else pinned.push(c.gen[n].h); }
    const tones = spread(names.filter(n => !out[n]).map(n => ({ n, ...(autoTone(n) || { h: null }) })).filter(t => t.h != null), pinned);
    for (const t of tones) { out[t.n] = readable(t, dark); src[t.n] = 'ava'; }
    for (const n of [...names.filter(x => !out[x]), ...genNames.filter(x => !out[x])]) {
        const g = Object.entries(c.gen).find(([k]) => A.sameName(k, n))?.[1];
        if (g?.h != null) { out[n] = readable(g, dark); src[n] = 'gen'; }
    }
    return { pal: out, src };
}
/** 0.90: у говорящего нет цвета — выдать свой (подальше от занятых) и запомнить. */
function giveColor(name, pal) {
    const c = cfg();
    const taken = Object.values(pal).map(hueOf).filter(h => h != null);
    const h = freeHue(taken, seedOf(name));
    c.gen[name] = { h, s: 0.55 };
    A.saveSettings?.();
    const col = readable(c.gen[name], palMemo.dark !== false);
    pal[name] = col;
    if (palMemo.src) palMemo.src[name] = 'gen';
    return col;
}
function nameForms() {
    if (palMemo.forms && Date.now() - palMemo.at < 800) return palMemo.forms;
    palMemo.forms = nameFormsNow();
    return palMemo.forms;
}
function nameFormsNow() {
    const out = [];
    const seen = new Set();
    const add = (full) => {
        if (!full || seen.has(A.norm(full))) return;
        seen.add(A.norm(full));
        const short = A.shortName?.(full) || '';
        const words = String(full).split(/\s+/).filter(Boolean);
        const last = words.length > 1 && words[words.length - 1].length >= 4 ? words[words.length - 1] : '';   // 0.90: и по фамилии («буркнул Барнс»)
        out.push({ full, forms: [short, words[0], last].filter(Boolean) });
    };
    for (const n of members()) add(n);
    try { for (const p of A.peopleList?.() || []) add(p?.name); } catch { /* */ }
    return out;
}

// ───────────── на экране ─────────────

function unpaint(text) {
    text.querySelectorAll('span.lf-qd, span.lf-qn').forEach(sp => { const p = sp.parentNode; while (sp.firstChild) p.insertBefore(sp.firstChild, sp); sp.remove(); p.normalize?.(); });
    text.querySelectorAll('q[data-lf-qx]').forEach(q => { q.style.removeProperty('color'); delete q.dataset.lfQx; });
}
/** 0.97: цвет обычного текста абзаца. */
function plainOf(block) {
    try { return getComputedStyle(block).color || ''; } catch { return ''; }
}
/**
 * Всё, что покраске надо знать о цветах, — до первой вставки. 1.9: раньше цвет спрашивали между вставками, и браузер на каждый
 * кусок реплики пересчитывал стили всего чата: сотня постов при открытии — десятки секунд, пока страница стоит колом.
 *  plain — цвет обычного текста абзаца; tint — узлы, которые перекрасила чужая обёртка (0.97: не наша, не оформление Life и
 *  не сам <q> — ему цвет текста вернём); у кавычек — цвет вокруг них.
 */
function look(text) {
    const memo = new Map(), at = (el) => { if (!el) return ''; let c = memo.get(el); if (c === undefined) memo.set(el, c = plainOf(el)); return c; };
    const out = [];
    for (const block of text.querySelectorAll('p, li, blockquote')) {
        if (block.querySelector('p, li, blockquote')) continue;   // только листья — без двойной покраски
        const plain = at(block);
        for (const f of linesOf(block)) {
            Object.assign(f, { block, plain, tint: new Set() });
            const qs = new Set(f.qs.map(q => q.el));
            for (const q of f.qs) q.around = at(q.el.parentElement);
            if (plain && DASH.test(f.flat)) for (const node of f.nodes) {
                let ours = false, inQ = null;
                for (let el = node.parentElement; el && el !== block; el = el.parentElement) { if (el.matches?.('.lf-f, a, code')) { ours = true; break; } if (!inQ && qs.has(el)) inQ = el; }
                if (ours) continue;
                const c = at(node.parentElement);
                if (c !== plain && !(inQ && c === at(inQ))) f.tint.add(node);
            }
            out.push(f);
        }
    }
    return out;
}
/** Строки блока: текстовые узлы подряд, новая строка — после <br>. → [{ nodes, map, flat, qs }]; qs — кавычки <q>. */
function linesOf(block) {
    const lines = [];
    let cur = { nodes: [], map: [], flat: '', qs: [] };
    const push = () => { if (cur.flat.trim()) lines.push(cur); cur = { nodes: [], map: [], flat: '', qs: [] }; };
    const walk = (n) => {
        for (const ch of [...n.childNodes]) {
            if (ch.nodeType === 1) {
                if (ch.nodeName === 'BR') { push(); continue; }
                if (ch.matches?.('.lf-own, .lf-frame, script, style, button, .lf-pchips, details, .mes_reasoning_details')) continue;
                if (ch.nodeName === 'Q') { const line = cur, s = cur.flat.length; walk(ch); if (cur === line && cur.flat.length > s) cur.qs.push({ from: s, to: cur.flat.length, el: ch }); continue; }
                walk(ch);
            } else if (ch.nodeType === 3) {
                const t = ch.data;
                for (let i = 0; i < t.length; i++) {
                    const c = t[i];
                    if (/\s/.test(c)) { if (!cur.flat || cur.flat.endsWith(' ')) continue; cur.flat += ' '; } else cur.flat += c;
                    cur.map.push([cur.nodes.length, i]);
                }
                cur.nodes.push(ch);
            }
        }
    };
    walk(block);
    push();
    return lines;
}
function wrap(f, from, to, color, cls = 'lf-qd', test = null) {
    const first = f.map[from], lastC = f.map[to - 1];
    if (!first || !lastC || !color) return 0;
    let n = 0;
    for (let ni = lastC[0]; ni >= first[0]; ni--) {
        const node = f.nodes[ni];
        const a = ni === first[0] ? first[1] : 0;
        const b = ni === lastC[0] ? lastC[1] + 1 : node.data.length;
        if (b <= a || !node.data.slice(a, b).trim()) continue;
        if (test && !test(node)) continue;
        let mid = node;
        if (b < node.data.length) node.splitText(b);
        if (a > 0) mid = node.splitText(a);
        const sp = document.createElement('span');
        sp.className = cls;
        sp.style.color = color;
        mid.parentNode.insertBefore(sp, mid);
        sp.appendChild(mid);
        n++;
    }
    return n;
}
const NEUTRAL = 'var(--k-quote, var(--SmartThemeQuoteColor))';
/** Кто говорит: первое имя в ремарке; иначе — по полу ремарки (автор, последний названный того же пола, персона). */
function whoOf(rem, st, before = '') {
    const g = remarkGender(rem);
    const hit = firstNamed(rem, st.forms, g);
    // «— она обняла Хеди»: местоимение раньше имени — подлежащее оно, а имя (несклоняемое) — кого обняли
    const pro = lowKey(rem).search(/(?<![а-я])(он|она)(?![а-я])/);
    const named = hit && !(pro >= 0 && pro < hit.at) ? hit.name : '';
    if (named) { const ng = genderOf(named); if (ng) st.last[ng] = named; return named; }
    if (!g) return st.author;
    // «Морган вбежала в комнату. «Папа сказал!» — она обняла Хеди» — она та, кто назван в этом же абзаце перед репликой
    const near = allNamed(before, st.forms).reverse().find(x => genderOf(x.name) === g)?.name;
    if (near) return near;
    const ag = genderOf(st.author);
    if (!ag || g === ag) return st.author;
    // пол не автора: кто этого пола упоминался в посте последним, кто говорил, иначе персона / участник
    return st.seen[g] || st.last[g] || [userName(), ...members()].find(n => n && !A.sameName(n, st.author) && genderOf(n) === g) || '';
}
/** Кого назвали в тексте (и в повествовании) — по полу, последнего: для «она» в следующих строках. */
function saw(text, st) { for (const x of allNamed(text, st.forms)) { const g = genderOf(x.name); if (g) st.seen[g] = x.name; } }
function colorOf(who, st) {
    if (!who) return NEUTRAL;
    const key = Object.keys(st.pal).find(x => A.sameName(x, who));
    if (key) return st.pal[key];
    if (!st.forms.some(f => A.sameName(f.full, who))) return NEUTRAL;
    return giveColor(who, st.pal);
}
/** Ремарка около кавычек: после — до конца фразы (до следующих кавычек), перед двоеточием — сама фраза. */
const aroundOf = (flat, q, kind) => kind === 'colon'
    ? (flat.slice(0, q.from).split(/[.!?…]\s/).pop() || '')
    : flat.slice(q.to).split(/[«"“„]/)[0].split(/[.!?…](\s|$)/)[0];
function paintLine(f, st) {
    const flat = f.flat;
    if (DASH.test(flat)) {
        const parts = speechParts(flat, st.forms);
        if (!parts.length) return 0;
        const rem = parts.filter(p => !p.speech).map(p => flat.slice(p.from, p.to)).join(' ');
        const color = colorOf(whoOf(rem, st), st);
        saw(flat, st);
        // 0.97: «древний баг — красит весь абзац» (её #850, 29.11): строку-реплику целиком заворачивают в <q> (регекс
        // «диалоги через тире» — от «— » до первого тега), а Колоризатор красит q — ремарка и тире выходили цветом q.
        // Теперь <q> в строке-реплике — цветом текста (речь всё равно красится своим span), а всё, что не речь и что
        // перекрасила любая другая чужая обёртка, — span.lf-qn цветом текста.
        const plain = f.plain;
        if (plain) for (const q of f.qs) { q.el.dataset.lfQx = '1'; q.el.style.color = plain; }
        const jobs = [];
        let at = 0;
        for (const p of parts) {
            if (!p.speech) continue;
            if (p.from > at) jobs.push({ from: at, to: p.from, speech: false });
            jobs.push(p);
            at = p.to;
        }
        if (at < flat.length) jobs.push({ from: at, to: flat.length, speech: false });
        const tinted = plain && f.tint.size ? (node) => f.tint.has(node) : null;
        let n = 0;
        for (const p of jobs.reverse()) n += p.speech ? wrap(f, p.from, p.to, color) : (tinted ? wrap(f, p.from, p.to, plain, 'lf-qn', tinted) : 0);
        return n;
    }
    // реплики в кавычках: сперва кто (по порядку), потом обёртка (с конца — позиции не съезжают)
    const jobs = [];
    let seenTo = 0;
    for (const q of f.qs) {
        const kind = speechQuote(flat, q.from, q.to);
        if (!kind) continue;
        const qt = flat.slice(q.from, q.to);
        const parts = quoteParts(qt, st.forms);
        if (!parts.length) continue;
        const inner = parts.filter(p => !p.speech).map(p => qt.slice(p.from, p.to)).join(' ');
        const before = flat.slice(0, q.from);
        saw(flat.slice(seenTo, q.from), st);
        seenTo = q.to;
        const color = colorOf(whoOf(`${inner} ${aroundOf(flat, q, kind)}`, st, before.split(/[«"“„]/).pop()), st);
        jobs.push({ q, parts, color, plain: q.around || 'var(--SmartThemeBodyColor)' });
    }
    saw(flat.slice(seenTo), st);
    let n = 0;
    for (const j of jobs.reverse()) for (const p of [...j.parts].reverse()) n += wrap(f, j.q.from + p.from, j.q.from + p.to, p.speech ? j.color : j.plain, p.speech ? 'lf-qd' : 'lf-qn');
    return n;
}
/** 0.96: цвет человека — полоска у «подряд от одного», страница героя ('' — своего нет или цвет реплик выключен). */
export function qcolorName(name, el) {
    try {
        if (!name || !qcolorOn()) return '';
        const pal = palette(el || document.querySelector('#chat .mes_text') || document.body);
        const k = Object.keys(pal).find(x => A.sameName(x, name));
        return k ? pal[k] : '';
    } catch { return ''; }
}
const palSig = (pal) => Object.entries(pal).map(([n, c]) => `${n}=${c}`).join(',');

/** Надо ли красить этот пост. → { text, h, author } или null; лишнюю старую покраску снимает сама. */
function need(el, id) {
    const text = el?.querySelector?.('.mes_text');
    if (!text) return null;
    const m = A.chatArr()?.[id];
    if (!m || m.is_system || !qcolorOn()) { if (text.querySelector('span.lf-qd, span.lf-qn, q[data-lf-qx]')) unpaint(text); text.dataset.lfQc = ''; return null; }
    const pal = palette(text);
    const h = A.hash(m.mes || '');
    // таверна перерисовала тот же текст в том же узле (отмена правки, перевод) — метка осталась, а покраски нет: красить заново
    if (text.dataset.lfQc === `${h}|${palSig(pal)}` && (text.dataset.lfQcN === '0' || text.querySelector('span.lf-qd, span.lf-qn'))) return null;
    return { text, h, pal, author: m.is_user ? userName() : (A.canonName(m.name || '') || m.name || '') };
}
function colour(j) {
    const st = { author: j.author, last: {}, seen: {}, pal: j.pal, forms: nameForms() };
    let n = 0;
    for (const f of j.lines) n += paintLine(f, st);
    j.text.dataset.lfQc = `${j.h}|${palSig(palMemo.pal || j.pal)}`;   // выданные по ходу цвета — уже в подписи
    j.text.dataset.lfQcN = String(n);
}
/** Покрасить пост сейчас. */
export function paintQcolor(el, id) {
    const j = need(el, id);
    if (!j) return;
    unpaint(j.text);
    j.lines = look(j.text);
    colour(j);
}
// 1.9: весь чат — пачками, снизу вверх (сперва то, что на экране): снять старое у всей пачки, прочитать цвета, вставить —
// один пересчёт стилей на пачку, а не на каждый кусок текста; между пачками страница живёт
const queue = new Map();
let queueT = 0;
const PACK = 12;
export function queueQcolor(el, id) {
    queue.set(el, id);
    if (!queueT) queueT = setTimeout(flush, 0);
}
function flush() {
    queueT = 0;
    const jobs = [];
    for (const [el, id] of [...queue].reverse()) {
        queue.delete(el);
        if (!el.isConnected) continue;
        try { const j = need(el, id); if (j) jobs.push(j); } catch (e) { console.warn('[Life] цвет реплик', e); }
        if (jobs.length >= PACK) break;
    }
    const ok = (f) => (j) => { if (j.bad) return; try { f(j); } catch (e) { j.bad = true; console.warn('[Life] цвет реплик', e); } };
    jobs.forEach(ok((j) => unpaint(j.text)));
    jobs.forEach(ok((j) => { j.lines = look(j.text); }));
    jobs.forEach(ok(colour));
    if (queue.size && !queueT) queueT = setTimeout(flush, jobs.length ? 30 : 0);
}

// ───────────── настройки: свой цвет ─────────────

const SRC_WORD = { own: 'свой', dc: 'как в Колоризаторе', ava: 'из аватарки', gen: 'выдан Life' };
export function qcolorHtml() {
    if (!A?.hasChat?.()) return '';
    const c = cfg();
    const el = document.querySelector('#chat .mes .mes_text') || document.body;
    const pal = palette(el);
    const src = palMemo.src || {};
    const names = [...members(), ...Object.keys(pal).filter(n => !members().some(x => A.sameName(x, n)))];
    if (!names.length) return '';
    const hex = (v) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? v : '#c8a2c8');
    return `<details class="lf-more"><summary><b>Цвета реплик</b> — у каждого свой; свой цвет поверх</summary>
        <div class="lf-hint">Реплики — цветом того, кто говорит; ремарка и текст вокруг — обычным, даже внутри «кавычек». У карточек — цвет Колоризатора, у остальных Life выдаёт свой и запоминает.</div>
        <div class="lf-qc-list">${names.map(n => { const k = Object.keys(c.map).find(x => A.sameName(x, n)); const v = k ? c.map[k] : ''; const from = SRC_WORD[src[n]] || 'появится, когда заговорит'; return `<label class="lf-qc-row"><span style="color:${A.esc(pal[n] || 'inherit')}">— ${A.esc(A.shortName?.(n) || n)}</span><input type="color" data-qc-name="${A.esc(n)}" value="${hex(v)}">${v ? `<button class="lf-chip x" data-act="qc-clear" data-name="${A.esc(n)}">как было</button>` : `<small>${from}</small>`}</label>`; }).join('')}</div>
    </details>`;
}
function setOwn(n, v) {
    const c = cfg();
    for (const k of Object.keys(c.map)) if (A.sameName(k, n)) delete c.map[k];
    if (/^#[0-9a-f]{6}$/i.test(String(v || ''))) c.map[n] = v;
    palMemo = { at: 0, dark: null, pal: null, src: null, forms: null };
    A.saveSettings();
    A.paintSoon?.();
    A.render?.();
}
/** Поле цвета (change в хабе). true — обработано. */
export function qcolorInput(el) {
    const n = el?.dataset?.qcName;
    if (!n) return false;
    setOwn(n, el.value);
    return true;
}
/** «как было» — снять свой цвет. */
export function qcolorClick(act, el) {
    if (act !== 'qc-clear') return false;
    setOwn(el.dataset.name || '', '');
    return true;
}
