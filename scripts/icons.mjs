// Genera los íconos PNG de Lina (flor de cinco pétalos rosa viejo sobre marfil) sin dependencias.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const IVORY = hex('#FAF6EF'), BLUSH = hex('#F1DCD8'), ROSE = hex('#C27C84'), DEEP = hex('#9A4F5A'), SAGE = hex('#7F9A7A');

function crcTable() { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; }
const T = crcTable();
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = T[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); }

function shade(x, y, maskable) {
  // coordenadas normalizadas -1..1
  const s = maskable ? 0.72 : 1; // zona segura para maskable
  const X = x / s, Y = y / s;
  const r = Math.hypot(X, Y);
  if (!maskable && r > 0.96) return null; // fondo transparente fuera del círculo
  let col = maskable ? BLUSH : (r > 0.9 ? IVORY : BLUSH);
  // pétalos
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const cx = Math.cos(a) * 0.3, cy = Math.sin(a) * 0.3;
    // elipse orientada radialmente
    const dx = X - cx, dy = Y - cy;
    const u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a);
    if ((u / 0.27) ** 2 + (v / 0.19) ** 2 <= 1) col = (u / 0.27) ** 2 + (v / 0.19) ** 2 > 0.72 ? DEEP : ROSE;
  }
  if (r < 0.12) col = SAGE;
  if (r < 0.06) col = IVORY;
  return col;
}

function png(size, maskable) {
  const SS = 4, raw = Buffer.alloc(size * (size * 4 + 1));
  for (let py = 0; py < size; py++) {
    raw[py * (size * 4 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      let rr = 0, gg = 0, bb = 0, aa = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const x = ((px + (sx + 0.5) / SS) / size) * 2 - 1, y = ((py + (sy + 0.5) / SS) / size) * 2 - 1;
        const c = shade(x, y, maskable);
        if (c) { rr += c[0]; gg += c[1]; bb += c[2]; aa += 1; }
      }
      const o = py * (size * 4 + 1) + 1 + px * 4, n = SS * SS;
      raw[o] = aa ? rr / aa : 0; raw[o + 1] = aa ? gg / aa : 0; raw[o + 2] = aa ? bb / aa : 0; raw[o + 3] = (aa / n) * 255;
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

writeFileSync('public/icons/icon-192.png', png(192, false));
writeFileSync('public/icons/icon-512.png', png(512, false));
writeFileSync('public/icons/maskable-512.png', png(512, true));
writeFileSync('public/icons/apple-touch-icon.png', png(180, true));

const petals = [0, 1, 2, 3, 4].map((i) => {
  const deg = -90 + i * 72;
  return `<ellipse cx="32" cy="32" rx="8.6" ry="6.1" fill="#C27C84" stroke="#9A4F5A" stroke-width="1.2" transform="rotate(${deg} 32 32) translate(9.6 0)"/>`;
}).join('');
writeFileSync('public/favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#F1DCD8"/>${petals}<circle cx="32" cy="32" r="3.8" fill="#7F9A7A"/><circle cx="32" cy="32" r="1.9" fill="#FAF6EF"/></svg>`);
console.log('íconos generados');
