// Generates PWA PNG icons and the SVG favicon without any dependency.
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(process.cwd(), 'public', 'icons');
fs.mkdirSync(OUT, { recursive: true });

const BG = [11, 14, 17, 255];
const GOLD = [240, 185, 11, 255];
const GOLD_SOFT = [240, 185, 11, 150];

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function png(size, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    pixels.copy(raw, rowStart + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/** Rounded-rect membership test in normalized 0..1 space. */
function inRoundRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

/** Distance from point to segment, normalized space. */
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function drawIcon(size, { maskable = false } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  // Maskable icons must keep content inside the 80% safe zone.
  const inset = maskable ? 0.10 : 0.06;
  const s = 1 - inset * 2;
  const at = (nx, ny) => inset + nx * s;

  const bars = [
    [0.30, 0.62, 0.40, 0.88],
    [0.45, 0.44, 0.55, 0.88],
    [0.60, 0.24, 0.70, 0.88]
  ];

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = (x + 0.5) / size;
      const py = (y + 0.5) / size;
      let color = BG;

      const bgShape = maskable
        ? inRoundRect(px, py, 0, 0, 1, 1, 0)
        : inRoundRect(px, py, 0.015, 0.015, 0.985, 0.985, 0.225);
      if (!bgShape) {
        color = [0, 0, 0, 0];
      } else {
        // subtle gold glow behind the mark
        const glow = Math.max(0, 1 - Math.hypot(px - 0.5, py - 0.52) * 1.5);
        if (glow > 0.02) color = [Math.round(BG[0] + glow * 22), Math.round(BG[1] + glow * 16), Math.round(BG[2] + glow * 3), 255];

        for (const [x0, y0, x1, y1] of bars) {
          if (inRoundRect(px, py, at(x0), at(y0), at(x1), at(y1), 0.022)) color = GOLD;
        }
        // ascending trend line
        if (distToSegment(px, py, at(0.27), at(0.40), at(0.73), at(0.16)) < 0.032) color = GOLD_SOFT;
        if (distToSegment(px, py, at(0.27), at(0.40), at(0.73), at(0.16)) < 0.018) color = GOLD;
      }

      const i = (y * size + x) * 4;
      buf[i] = color[0];
      buf[i + 1] = color[1];
      buf[i + 2] = color[2];
      buf[i + 3] = color[3];
    }
  }
  return png(size, buf);
}

fs.writeFileSync(path.join(OUT, 'icon-192.png'), drawIcon(192));
fs.writeFileSync(path.join(OUT, 'icon-512.png'), drawIcon(512));
fs.writeFileSync(path.join(OUT, 'icon-maskable-512.png'), drawIcon(512, { maskable: true }));
fs.writeFileSync(path.join(OUT, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#0B0E11"/>
  <rect x="19" y="34" width="7" height="16" rx="2" fill="#F0B90B"/>
  <rect x="28.5" y="27" width="7" height="23" rx="2" fill="#F0B90B"/>
  <rect x="38" y="19" width="7" height="31" rx="2" fill="#F0B90B"/>
  <path d="M18 24.5 46 12" stroke="#F0B90B" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/>
</svg>`);

console.log('icons written to public/icons:', fs.readdirSync(OUT).join(', '));
