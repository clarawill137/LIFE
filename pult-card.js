// Пульт мастера (0.80): как карточка стиля или тона превращается в текст для модели. Один формат на всё —
// надстройки авторов, тон-карточки (режимы) — чтобы модель видела одинаковую схему: что это → ритм → приёмы
// (их проверяет Летописец) → как строится сцена → какое правило основы заменяется → образец.

import { BASE_RULES } from './pult-styles.js';

export const POWERS = [['bg', 'фон', 'только словарь и ритм'], ['mid', 'заметно', '+ приёмы'], ['lead', 'ведёт', '+ как строится сцена']];
export const powerWord = (p) => (POWERS.find(x => x[0] === p) || POWERS[1])[1];

const quote = (s) => `«${String(s || '').trim()}»`;
const swapLines = (swap) => (swap || []).filter(([r]) => BASE_RULES[r]).map(([r, t]) => `На эту сцену вместо правила основы ${quote(BASE_RULES[r])} — ${t}.`);
const techLines = (tech) => tech.map(([, t], k) => `${k + 1}) ${t}`).join('\n');
const sampleLine = (s) => `Образец манеры — наш текст, слова не копируй, держи ритм и приёмы:\n«${String(s || '').trim()}»`;

/** Надстройка-стиль. power: bg | mid | lead; who — только для этого персонажа. */
export function styleText(s, { power = 'mid', who = '', head = '' } = {}) {
    const lines = [`${head || '◆ Надстройка'} ${quote(`${s.n} · ${s.tag}`)} — ${powerWord(power)}${who ? `, только для ${who}: его реплики, его внутренний голос и абзацы, где он в фокусе; остальные — по основе` : ', на всю сцену'}.`];
    lines.push(`Что это: ${s.what}`);
    lines.push(`Ритм и словарь: ${s.rhythm}`);
    if (power === 'bg') {
        lines.push('Сила «фон»: от стиля берутся только словарь и ритм; приёмы, строй сцены и всё остальное — по основе.');
    } else {
        lines.push(`Приёмы — их видно в тексте, после ответа проверю каждый:\n${techLines(s.tech)}`);
        if (power === 'lead' && s.build) lines.push(`Как строится сцена: ${s.build}`);
        lines.push(...swapLines(s.swap));
    }
    lines.push(sampleLine(s.sample));
    return lines.join('\n');
}

/** Тон-карточка по уровню ползунка 0–100. Пусто — ниже 15. */
export function toneText(t, v) {
    v = Math.round(Number(v) || 0);
    if (v < 15) return '';
    if (v < 40) return `◆ ${t.n} ${v}% — оттенок: ${t.low}.`;
    if (v < 70) return `◆ ${t.n} ${v}% — заметно: ${t.what} Главное: ${t.tech.slice(0, 2).map(([, x]) => x).join(' ')}`;
    const lines = [`◆ ${t.n} ${v}%${t.mn ? ` — режим ${quote(t.mn)}` : ' — ведёт'}. ${t.what}`];
    lines.push(`Приёмы — их видно в тексте, после ответа проверю каждый:\n${techLines(t.tech)}`);
    lines.push(...swapLines(t.swap));
    lines.push(sampleLine(t.sample));
    return lines.join('\n');
}

/** Короткие подписи приёмов (для Летописца и полоски «как держится»): первые слова до двоеточия или 6 слов. */
export function techLabel(text) {
    const s = String(text || '').trim();
    const head = s.split(/[:—]/)[0].trim();
    const words = head.split(/\s+/);
    return (words.length <= 7 ? head : words.slice(0, 6).join(' ') + '…').replace(/[.,;]+$/, '');
}
