// Простой zip без сжатия (store) — выгрузить несколько лорбуков одним файлом (0.82). Без библиотек: CRC32, заголовки
// файлов, оглавление. Имена — UTF-8 (флаг 11), чтобы «Баки — Хеди.json» открывался с русскими буквами.

let table = null;
function crcTable() {
    if (table) return table;
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
    }
    return table;
}
export function crc32(bytes) {
    const t = crcTable();
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = t[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}

const enc = (s) => new TextEncoder().encode(s);

function dosTime(d) {
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
    const date = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return { time, date };
}

/** files: [{ name, data: строка | Uint8Array }] → Uint8Array zip-архива. */
export function makeZip(files, when = new Date()) {
    const { time, date } = dosTime(when);
    const parts = [];
    const central = [];
    let offset = 0;
    const used = new Set();
    for (const f of files) {
        let name = String(f.name || 'file').replace(/[\\/:*?"<>|]+/g, '_');
        // одинаковые имена в одном архиве — с номером
        if (used.has(name)) { const dot = name.lastIndexOf('.'); let k = 2; while (used.has(`${name.slice(0, dot)} (${k})${name.slice(dot)}`)) k++; name = `${name.slice(0, dot)} (${k})${name.slice(dot)}`; }
        used.add(name);
        const nb = enc(name);
        const data = typeof f.data === 'string' ? enc(f.data) : f.data;
        const crc = crc32(data);
        const head = new DataView(new ArrayBuffer(30));
        head.setUint32(0, 0x04034b50, true);
        head.setUint16(4, 20, true);
        head.setUint16(6, 0x0800, true);
        head.setUint16(8, 0, true);
        head.setUint16(10, time, true);
        head.setUint16(12, date, true);
        head.setUint32(14, crc, true);
        head.setUint32(18, data.length, true);
        head.setUint32(22, data.length, true);
        head.setUint16(26, nb.length, true);
        head.setUint16(28, 0, true);
        parts.push(new Uint8Array(head.buffer), nb, data);
        const cd = new DataView(new ArrayBuffer(46));
        cd.setUint32(0, 0x02014b50, true);
        cd.setUint16(4, 20, true);
        cd.setUint16(6, 20, true);
        cd.setUint16(8, 0x0800, true);
        cd.setUint16(10, 0, true);
        cd.setUint16(12, time, true);
        cd.setUint16(14, date, true);
        cd.setUint32(16, crc, true);
        cd.setUint32(20, data.length, true);
        cd.setUint32(24, data.length, true);
        cd.setUint16(28, nb.length, true);
        cd.setUint32(42, offset, true);
        central.push(new Uint8Array(cd.buffer), nb);
        offset += 30 + nb.length + data.length;
    }
    const cdSize = central.reduce((a, x) => a + x.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);
    const all = [...parts, ...central, new Uint8Array(end.buffer)];
    const out = new Uint8Array(all.reduce((a, x) => a + x.length, 0));
    let p = 0;
    for (const x of all) { out.set(x, p); p += x.length; }
    return out;
}

/** Отдать файл на скачивание (айфон покажет «Загрузить»). */
export function download(name, data, type = 'application/octet-stream') {
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.append(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
}
