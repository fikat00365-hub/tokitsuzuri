// 時綴りの鞄 v0.1 — ZIP の読み取り（仕様書の追補 4章）
//
// 外部の部品は使わない。展開には、ブラウザに最初から備わっている DecompressionStream を使う。
// 端末の中だけで処理し、外へは何も送らない。
// 対応：通常の ZIP（無圧縮・deflate 圧縮）。暗号化された ZIP と ZIP64（4GB を超えるもの）は扱わない。

const SIG_EOCD = 0x06054b50; // 終わりの目印
const SIG_CEN = 0x02014b50; // 目次
const SIG_LOC = 0x04034b50; // 各ファイルの頭

export class ZipError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function findEnd(view) {
  const min = Math.max(0, view.byteLength - 22 - 0xffff);
  for (let i = view.byteLength - 22; i >= min; i--) {
    if (view.getUint32(i, true) === SIG_EOCD) return i;
  }
  return -1;
}

/** ファイル名を文字にする。UTF-8 の印が無いときは UTF-8、だめなら Shift_JIS で読む */
function decodeName(bytes, utf8Flag) {
  if (!utf8Flag) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      try {
        return new TextDecoder('shift_jis').decode(bytes);
      } catch {
        /* 下へ */
      }
    }
  }
  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * ZIP の目次を読む。
 * @param {ArrayBuffer} buffer
 * @returns {Array<{name: string, flags: number, method: number, crc: number, csize: number, usize: number, local: number}>}
 */
export function listZip(buffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 22) throw new ZipError('not-zip');
  const end = findEnd(view);
  if (end < 0) throw new ZipError('not-zip');
  const count = view.getUint16(end + 10, true);
  const cdOffset = view.getUint32(end + 16, true);
  if (count === 0xffff || cdOffset === 0xffffffff) throw new ZipError('zip64');

  const entries = [];
  let p = cdOffset;
  for (let i = 0; i < count; i++) {
    if (p + 46 > view.byteLength || view.getUint32(p, true) !== SIG_CEN) throw new ZipError('broken');
    const flags = view.getUint16(p + 8, true);
    const method = view.getUint16(p + 10, true);
    const crc = view.getUint32(p + 16, true);
    const csize = view.getUint32(p + 20, true);
    const usize = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    if (p + 46 + nameLen > view.byteLength) throw new ZipError('broken');
    const name = decodeName(new Uint8Array(buffer, p + 46, nameLen), (flags & 0x800) !== 0);
    entries.push({ name, flags, method, crc, csize, usize, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function inflateRaw(data, maxBytes) {
  if (typeof DecompressionStream === 'undefined') throw new ZipError('unsupported');
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new ZipError('too-large');
      }
      chunks.push(value);
    }
  } catch (err) {
    if (err instanceof ZipError) throw err;
    throw new ZipError('broken');
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.byteLength;
  }
  return out;
}

let crcTable = null;
function crc32(bytes) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * ZIP の中の1ファイルを取り出す。maxBytes を超えるものは取り出さない（展開しすぎ対策）。
 * 取り出したあと、壊れていないか（大きさと CRC）を確かめる。
 * @returns {Promise<Uint8Array>}
 */
export async function readEntry(buffer, entry, maxBytes) {
  if (entry.flags & 0x1) throw new ZipError('encrypted');
  if (entry.usize > maxBytes) throw new ZipError('too-large');
  const view = new DataView(buffer);
  const lp = entry.local;
  if (lp + 30 > view.byteLength || view.getUint32(lp, true) !== SIG_LOC) throw new ZipError('broken');
  const start = lp + 30 + view.getUint16(lp + 26, true) + view.getUint16(lp + 28, true);
  if (start + entry.csize > view.byteLength) throw new ZipError('broken');
  const data = new Uint8Array(buffer, start, entry.csize);
  let out;
  if (entry.method === 0) out = data.slice();
  else if (entry.method === 8) out = await inflateRaw(data, maxBytes);
  else throw new ZipError('method');
  if (out.byteLength !== entry.usize || crc32(out) !== entry.crc) throw new ZipError('broken');
  return out;
}
