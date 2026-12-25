// Minimalist ballot box icon for Secret Ballot (no external assets).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function drawPixel(x, y, n) {
  const u = (x + 0.5) / n;
  const v = (y + 0.5) / n;
  const bg = 0x2e4a6b;      // calm indigo-slate
  const paper = 0xf5f3ee;   // warm paper white
  const slot = 0x1b2e45;    // deep slot shadow
  const line = 0x2e4a6b;    // crisp mark on ballot

  // Ballot box body (lower rounded rectangle)
  const inBox = u >= 0.17 && u <= 0.83 && v >= 0.44 && v <= 0.82;
  const inBoxTopLip = u >= 0.14 && u <= 0.86 && v >= 0.44 && v <= 0.52;
  const inSlot = u >= 0.27 && u <= 0.73 && v >= 0.47 && v <= 0.505;

  // Ballot paper sliding into the slot (upper rectangle)
  const inPaper = u >= 0.34 && u <= 0.66 && v >= 0.17 && v <= 0.49;
  // Subtle horizontal ink line & check mark impression on paper
  const inPaperLine1 = u >= 0.41 && u <= 0.59 && v >= 0.25 && v <= 0.28;
  const inPaperLine2 = u >= 0.41 && u <= 0.54 && v >= 0.33 && v <= 0.36;

  // Subtle horizontal divider on box face
  const inBoxInner = u >= 0.22 && u <= 0.78 && v >= 0.56 && v <= 0.77;

  if (inPaper) {
    if (inPaperLine1 || inPaperLine2) return line;
    return paper;
  }
  if (inSlot) return slot;
  if (inBoxTopLip) return paper;
  if (inBox) {
    if (inBoxInner) return bg;
    return paper;
  }
  return bg;
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      data.writeUIntBE(drawPixel(x, y, n), y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
