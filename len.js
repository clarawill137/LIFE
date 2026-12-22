// 📏 Норма длины ответа (1.9, 22.12.2026) — та, что стоит во включённом пресете («2000–3500 words» в блоке длины GC).
// Её меняют в пресете, а Life держал свою («1300–2500 слов») в трёх местах — в «Пульте», «Камере» и «⤓ Продолжить» — и
// спорил с ним. Теперь спрашивает у пресета: поменяется там — поменяется и здесь.

const DEF = { lo: 2000, hi: 3500 };
const RE = /(\d{3,5})\s*[–—-]\s*(\d{3,5})\s*(?:words|слов)/i;

/** «2000–3500 words of narrative» → { lo, hi } или null. */
export function parseLen(text) {
    const m = String(text || '').match(RE);
    const lo = Number(m?.[1]), hi = Number(m?.[2]);
    return m && lo >= 100 && hi > lo && hi <= 12000 ? { lo, hi } : null;
}

let memo = { src: null, order: null, v: null };
/** Норма включённого пресета: { lo, hi, own } — own: число и правда из него; блок длины выключен или его нет — обычная. */
export function lenNorm(set = null) {
    try {
        const c = set || globalThis.SillyTavern?.getContext?.().chatCompletionSettings;
        const list = Array.isArray(c?.prompts) ? c.prompts : [];
        const p = list.find(x => x?.identifier === 'gc-len') || list.find(x => /длин|length/i.test(String(x?.name || '')) && parseLen(x?.content));
        const order = (c?.prompt_order || []).find(o => String(o?.character_id) === '100001')?.order || c?.prompt_order?.[0]?.order;
        const on = !!p && (order?.find(e => e?.identifier === p.identifier)?.enabled ?? p.enabled !== false);
        if (memo.v && memo.src === p?.content && memo.order === on) return memo.v;
        const got = on ? parseLen(p.content) : null;
        memo = { src: p?.content, order: on, v: got ? { ...got, own: true } : { ...DEF, own: false } };
        return memo.v;
    } catch { return { ...DEF, own: false }; }
}
/** «длина 2000–3500 слов» — для подсказок модели; своей нормы в пресете нет — без числа. */
export function lenText(n = lenNorm()) { return n.own ? `длина ${n.lo}–${n.hi} слов` : 'длина — как в пресете'; }
