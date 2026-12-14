/**
 * Lossless container-level metadata stripper for PNG, JPEG, and WebP.
 * Strips C2PA (caBX/JUMBF), EXIF, XMP, IPTC, and text chunks without re-encoding pixels.
 */

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_METADATA = new Set(["tEXt", "iTXt", "zTXt", "eXIf", "caBX", "c2pa", "pHYs", "tIME"]);
const WEBP_METADATA = new Set(["EXIF", "XMP ", "C2PA", "JUMB", "ICCP"]);

function fourCC(bytes, offset) {
  return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
}

function stripPng(bytes, view) {
  const parts = [bytes.subarray(0, 8)];
  let offset = 8;
  let sawIend = false;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false);
    const type = fourCC(bytes, offset + 4);
    const end = offset + 12 + length;
    if (end > bytes.length) return null;
    if (!PNG_METADATA.has(type)) parts.push(bytes.subarray(offset, end));
    offset = end;
    if (type === "IEND") {
      sawIend = true;
      break;
    }
  }
  return sawIend ? parts : null;
}

function stripJpeg(bytes, view) {
  const parts = [bytes.subarray(0, 2)];
  let offset = 2;
  while (offset + 2 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) return null;
    const marker = bytes[offset++];
    if (marker === 0xda) {
      parts.push(bytes.subarray(offset - 2));
      return parts;
    }
    if (marker === 0xd9) {
      parts.push(bytes.subarray(offset - 2, offset));
      return parts;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      parts.push(bytes.subarray(offset - 2, offset));
      continue;
    }
    if (offset + 2 > bytes.length) return null;
    const segLen = view.getUint16(offset, false);
    const end = offset + segLen;
    if (segLen < 2 || end > bytes.length) return null;
    const isMetaApp = marker === 0xe1 || marker === 0xeb || marker === 0xed || marker === 0xfe;
    if (!isMetaApp) parts.push(bytes.subarray(offset - 2, end));
    offset = end;
  }
  return null;
}

function stripWebp(bytes, view) {
  if (bytes.length < 12) return null;
  const header = bytes.slice(0, 12);
  const parts = [header];
  let offset = 12;
  let outputSize = 12;
  let sawPixels = false;
  while (offset + 8 <= bytes.length) {
    const name = fourCC(bytes, offset);
    const size = view.getUint32(offset + 4, true);
    const end = offset + 8 + size + (size & 1);
    if (end > bytes.length) return null;
    if (name === "VP8X") {
      if (size !== 10) return null;
      const chunk = bytes.slice(offset, end);
      chunk[8] &= ~0x0c; // clear EXIF & XMP flags
      parts.push(chunk);
      outputSize += chunk.length;
    } else if (!WEBP_METADATA.has(name)) {
      if (["VP8 ", "VP8L", "ANMF"].includes(name)) sawPixels = true;
      parts.push(bytes.subarray(offset, end));
      outputSize += end - offset;
    }
    offset = end;
  }
  if (!sawPixels || offset !== bytes.length) return null;
  new DataView(header.buffer).setUint32(4, outputSize - 8, true);
  return parts;
}

function concat(parts) {
  const total = parts.reduce((sum, p) => sum + p.byteLength, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.byteLength;
  }
  return out;
}

/**
 * Strip binary metadata chunks losslessly from a PNG, JPEG, or WebP Uint8Array.
 * Returns a new Uint8Array or null if format is unsupported/invalid.
 */
export function stripMetadataBytes(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length < 12) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let parts = null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8) parts = stripJpeg(bytes, view);
  else if (PNG_SIGNATURE.every((v, i) => bytes[i] === v)) parts = stripPng(bytes, view);
  else if (fourCC(bytes, 0) === "RIFF" && fourCC(bytes, 8) === "WEBP") parts = stripWebp(bytes, view);
  return parts ? concat(parts) : null;
}
