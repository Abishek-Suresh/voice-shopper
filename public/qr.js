// Byte-mode QR, version 5, error correction M, mask 0. Enough for a short UPI link.

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let value = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = value;
    LOG[value] = i;
    value <<= 1;
    if (value & 0x100) value ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
}

function mul(a, b) {
  if (!a || !b) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function generator(count) {
  let poly = [1];
  for (let i = 0; i < count; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= mul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

const GEN = generator(24);

function remainder(data) {
  const msg = data.concat(new Array(GEN.length - 1).fill(0));
  for (let i = 0; i < data.length; i += 1) {
    const lead = msg[i];
    if (!lead) continue;
    for (let j = 0; j < GEN.length; j += 1) msg[i + j] ^= mul(GEN[j], lead);
  }
  return msg.slice(data.length);
}

function dataBytes(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  const bits = [];
  const push = (value, length) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  for (const byte of bytes) push(byte, 8);
  const capacity = 86 * 8;
  if (bits.length > capacity) throw new Error("payment code is too long");
  const terminator = Math.min(4, capacity - bits.length);
  for (let i = 0; i < terminator; i += 1) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const pads = [0xec, 0x11];
  let pad = 0;
  while (bits.length < capacity) {
    push(pads[pad], 8);
    pad ^= 1;
  }
  const out = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let bit = 0; bit < 8; bit += 1) byte = (byte << 1) | bits[i + bit];
    out.push(byte);
  }
  return out;
}

function codewords(text) {
  const data = dataBytes(text);
  const blocks = [data.slice(0, 43), data.slice(43)];
  const ecs = blocks.map(remainder);
  const out = [];
  for (let i = 0; i < 43; i += 1) out.push(blocks[0][i], blocks[1][i]);
  for (let i = 0; i < 24; i += 1) out.push(ecs[0][i], ecs[1][i]);
  return out;
}

function setFinder(modules, reserved, row, col) {
  for (let r = -1; r <= 7; r += 1) {
    for (let c = -1; c <= 7; c += 1) {
      const y = row + r;
      const x = col + c;
      if (y < 0 || x < 0 || y >= modules.length || x >= modules.length) continue;
      const edge = r === -1 || c === -1 || r === 7 || c === 7;
      const dark = !edge && (r === 0 || c === 0 || r === 6 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      modules[y][x] = dark;
      reserved[y][x] = true;
    }
  }
}

function encode(text) {
  const size = 37;
  const modules = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved = Array.from({ length: size }, () => Array(size).fill(false));
  setFinder(modules, reserved, 0, 0);
  setFinder(modules, reserved, 0, size - 7);
  setFinder(modules, reserved, size - 7, 0);
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    modules[6][i] = dark;
    modules[i][6] = dark;
    reserved[6][i] = true;
    reserved[i][6] = true;
  }
  for (let r = -2; r <= 2; r += 1) {
    for (let c = -2; c <= 2; c += 1) {
      const y = 30 + r;
      const x = 30 + c;
      modules[y][x] = Math.max(Math.abs(r), Math.abs(c)) !== 1;
      reserved[y][x] = true;
    }
  }
  modules[size - 8][8] = true;
  reserved[size - 8][8] = true;
  for (let i = 0; i <= 5; i += 1) reserved[i][8] = true;
  reserved[7][8] = true;
  reserved[8][8] = true;
  reserved[8][7] = true;
  for (let i = 9; i < 15; i += 1) reserved[8][14 - i] = true;
  for (let i = 0; i < 8; i += 1) reserved[8][size - 1 - i] = true;
  for (let i = 8; i < 15; i += 1) reserved[size - 15 + i][8] = true;

  const bits = [];
  for (const byte of codewords(text)) {
    for (let i = 7; i >= 0; i -= 1) bits.push((byte >>> i) & 1);
  }
  let index = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const y = upward ? size - 1 - vert : vert;
        if (reserved[y][x]) continue;
        let dark = index < bits.length ? bits[index] === 1 : false;
        index += 1;
        if ((y + x) % 2 === 0) dark = !dark;
        modules[y][x] = dark;
      }
    }
  }

  const format = 0x5412;
  const place = (row, col, bit) => {
    modules[row][col] = ((format >>> bit) & 1) === 1;
  };
  for (let i = 0; i <= 5; i += 1) place(i, 8, i);
  place(7, 8, 6);
  place(8, 8, 7);
  place(8, 7, 8);
  for (let i = 9; i < 15; i += 1) place(8, 14 - i, i);
  for (let i = 0; i < 8; i += 1) place(8, size - 1 - i, i);
  for (let i = 8; i < 15; i += 1) place(size - 15 + i, 8, i);
  modules[size - 8][8] = true;
  return modules;
}

export function qrPayload(text) {
  return codewords(text);
}

export function qrModules(text) {
  return encode(text);
}

export function qrSvg(text) {
  const modules = encode(text);
  const size = modules.length;
  const cells = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (modules[row][col]) cells.push(`<rect x="${col}" y="${row}" width="1" height="1"/>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${size + 8} ${size + 8}" shape-rendering="crispEdges" role="img">${cells.join("")}</svg>`;
}
