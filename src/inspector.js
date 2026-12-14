import { createProvenance } from "./provenance.js";
import { isHeif } from "./imageFormats.js";

/**
 * Pure client-side binary forensic inspector for PNG, JPEG, WebP, and MP4/MOV/WebM.
 * Detects C2PA / JUMBF Content Credentials, SynthID / Google AI / Gemini / Veo tags,
 * EXIF, XMP, IPTC, GPS, and PNG text chunks — 100% locally in memory.
 */

const AI_SIGNATURE_PATTERNS = [
  { id: "c2pa", label: "C2PA Content Credentials (JUMBF)", regex: /\bc2pa\b|\bcaBX\b|jumb|c2ma|c2cs|c2pa\.actions|crJSON/i, severity: "high" },
  { id: "synthid", label: "Google SynthID Marker", regex: /synthid|synth_id|google\.synthid/i, severity: "high" },
  { id: "google_ai", label: "Google AI / Gemini / Imagen / Veo Tag", regex: /made with google ai|google generative|imagen|veo\b|gemini/i, severity: "high" },
  { id: "iptc_ai", label: "IPTC DigitalSourceType: Algorithmic Media", regex: /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|algorithmicMedia/i, severity: "high" },
  { id: "other_ai", label: "AI Generator Metadata (OpenAI / Midjourney / Firefly / SD)", regex: /openai|dall-?e|midjourney|adobe firefly|stable diffusion|comfyui|automatic1111|flux\b|sora\b/i, severity: "high" },
];

const ASCII_DECODER = new TextDecoder("latin1");
const VIDEO_SAMPLE_BYTES = 2 * 1024 * 1024;
const MP4_METADATA_BOXES = new Set(["udta", "meta", "uuid", "c2pa", "jumb"]);

function readUint32BE(u8, offset) {
  return ((u8[offset] << 24) | (u8[offset + 1] << 16) | (u8[offset + 2] << 8) | u8[offset + 3]) >>> 0;
}

function readUint16BE(u8, offset) {
  return (u8[offset] << 8) | u8[offset + 1];
}

function readUint32LE(u8, offset) {
  return (u8[offset] | (u8[offset + 1] << 8) | (u8[offset + 2] << 16) | (u8[offset + 3] << 24)) >>> 0;
}

function sliceToAscii(u8, start, len, cap = 65536) {
  const end = Math.min(u8.length, start + Math.min(len, cap));
  return ASCII_DECODER.decode(u8.subarray(start, end));
}

function detectFormat(u8, mime = "", name = "") {
  if (u8.length >= 8 && u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47) return "PNG";
  if (u8.length >= 3 && u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) return "JPEG";
  if (u8.length >= 12 && ASCII_DECODER.decode(u8.subarray(0, 4)) === "RIFF" && ASCII_DECODER.decode(u8.subarray(8, 12)) === "WEBP") return "WEBP";
  if (u8.length >= 12 && ASCII_DECODER.decode(u8.subarray(4, 8)) === "ftyp") {
    const brand = ASCII_DECODER.decode(u8.subarray(8, 12)).trim();
    if (isHeif(mime, name, brand)) return "HEIF";
    return brand.toLowerCase().includes("qt") ? "MOV" : "MP4";
  }
  if (u8.length >= 4 && u8[0] === 0x1a && u8[1] === 0x45 && u8[2] === 0xdf && u8[3] === 0xa3) return "WEBM";
  if (isHeif(mime, name)) return "HEIF";
  if (mime.includes("video") || /\.(mp4|mov|webm)$/i.test(name)) return "VIDEO";
  return "UNKNOWN";
}

async function pngTextField(type, data, budget) {
  const separator = data.indexOf(0);
  if (separator < 1 || separator > 79) return null;
  const key = ASCII_DECODER.decode(data.subarray(0, separator));
  let pos = separator + 1;
  const compressed = type === "zTXt" || (type === "iTXt" && data[pos] === 1);
  if (type === "iTXt") {
    if (data[pos] > 1 || data[pos + 1] !== 0) return null;
    pos += 2;
    for (let i = 0; i < 2; i++) {
      pos = data.indexOf(0, pos) + 1;
      if (!pos) return null;
    }
  } else if (type === "zTXt" && data[pos++] !== 0) return null;
  let payload = data.subarray(pos, pos + 65536);
  if (compressed) {
    if (budget.left-- <= 0 || data.length - pos > 65536 || typeof DecompressionStream !== "function") return null;
    try {
      const reader = new Blob([payload]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
      const output = new Uint8Array(65536);
      let size = 0;
      while (size < output.length) {
        const { done, value } = await reader.read();
        if (done) break;
        const part = value.subarray(0, output.length - size);
        output.set(part, size);
        size += part.length;
      }
      await reader.cancel();
      payload = output.subarray(0, size);
    } catch { return null; }
  }
  const decoder = type === "iTXt" ? new TextDecoder() : ASCII_DECODER;
  return { key, value: decoder.decode(payload) };
}

async function parsePng(u8, provenance) {
  const budget = { left: 8 };
  const chunks = [];
  let metadataBytes = 0;
  let scannedText = "";
  let pos = 8;
  while (pos + 12 <= u8.length) {
    const len = readUint32BE(u8, pos);
    const type = ASCII_DECODER.decode(u8.subarray(pos + 4, pos + 8));
    const dataStart = pos + 8;
    if (dataStart + len + 4 > u8.length) break;
    const isMeta = ["tEXt", "iTXt", "zTXt", "eXIf", "c2pa", "caBX", "pHYs", "tIME"].includes(type);
    if (isMeta) {
      metadataBytes += len + 12;
      const data = u8.subarray(dataStart, dataStart + len);
      const isText = ["tEXt", "iTXt", "zTXt"].includes(type);
      const field = isText ? await pngTextField(type, data, budget) : null;
      if (field || !isText) provenance.scan("PNG:" + type, data, field);
      const preview = field ? field.key + " " + field.value : isText ? "" : sliceToAscii(u8, dataStart, len, 16384);
      scannedText += "\n" + type + " " + preview;
      const cleanPreview = preview.replace(/[^\x20-\x7e]+/g, " ").trim().slice(0, 140);
      chunks.push({ type: `PNG:${type}`, bytes: len, preview: cleanPreview });
    }
    pos = dataStart + len + 4;
    if (type === "IEND") break;
  }
  return { chunks, metadataBytes, scannedText };
}

function parseJpeg(u8, provenance) {
  const chunks = [];
  let metadataBytes = 0;
  let scannedText = "";
  let pos = 2;
  while (pos + 4 <= u8.length) {
    if (u8[pos] !== 0xff) {
      pos++;
      continue;
    }
    while (pos < u8.length && u8[pos] === 0xff) pos++;
    if (pos >= u8.length) break;
    const marker = u8[pos++];
    if (marker === 0xda || marker === 0xd9) break; // SOS / EOI
    if (marker >= 0xd0 && marker <= 0xd8) continue;
    if (pos + 2 > u8.length) break;
    const segLen = readUint16BE(u8, pos);
    if (segLen < 2 || pos + segLen > u8.length) break;
    const isMeta = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (isMeta) {
      const preview = sliceToAscii(u8, pos + 2, segLen - 2, 16384);
      // Skip standard sRGB ICC_PROFILE color-space header (APP2) unless it contains AI provenance tags
      if (marker === 0xe2 && preview.startsWith("ICC_PROFILE") && !/c2pa|synthid|google|openai|gemini/i.test(preview)) {
        pos += segLen;
        continue;
      }
      metadataBytes += segLen + 2;
      scannedText += "\n" + preview;
      let label = `JPEG:APP${marker - 0xe0}`;
      if (marker === 0xfe) label = "JPEG:COM";
      else if (marker === 0xe1 && preview.startsWith("Exif")) label = "JPEG:EXIF";
      else if (marker === 0xe1 && preview.includes("adobe.com/xap")) label = "JPEG:XMP";
      else if (marker === 0xeb && /jumb|c2pa/i.test(preview)) label = "JPEG:C2PA(APP11)";
      else if (marker === 0xed) label = "JPEG:IPTC(APP13)";
      const cleanPreview = preview.replace(/[^\x20-\x7e]+/g, " ").trim().slice(0, 140);
      provenance.scan(label, u8.subarray(pos + 2, pos + segLen));
      chunks.push({ type: label, bytes: segLen - 2, preview: cleanPreview });
    }
    pos += segLen;
  }
  return { chunks, metadataBytes, scannedText };
}

function parseWebp(u8, provenance) {
  const chunks = [];
  let metadataBytes = 0;
  let scannedText = "";
  let pos = 12;
  while (pos + 8 <= u8.length) {
    const fourcc = ASCII_DECODER.decode(u8.subarray(pos, pos + 4));
    const len = readUint32LE(u8, pos + 4);
    const dataStart = pos + 8;
    if (dataStart + len > u8.length) break;
    if (["EXIF", "XMP ", "C2PA"].includes(fourcc)) {
      metadataBytes += len + 8;
      provenance.scan("WEBP:" + fourcc.trim(), u8.subarray(dataStart, dataStart + len));
      const preview = sliceToAscii(u8, dataStart, len, 16384);
      scannedText += "\n" + fourcc + " " + preview;
      chunks.push({
        type: `WEBP:${fourcc.trim()}`,
        bytes: len,
        preview: preview.replace(/[^\x20-\x7e]+/g, " ").trim().slice(0, 140),
      });
    }
    pos = dataStart + len + (len % 2);
  }
  return { chunks, metadataBytes, scannedText };
}

function parseMp4(u8, sampledText = null) {
  const chunks = [];
  let metadataBytes = 0;
  let scannedText = "";

  function readBox(pos, end, allowToEnd = true) {
    let size = readUint32BE(u8, pos);
    let headerSize = 8;
    if (size === 1 && pos + 16 <= end) {
      if (readUint32BE(u8, pos + 8) !== 0) return null;
      size = readUint32BE(u8, pos + 12);
      headerSize = 16;
    } else if (size === 0 && allowToEnd) {
      size = end - pos;
    }
    if (size < headerSize || pos + size > end) return null;
    return { size, headerSize };
  }

  function addMetadata(pos, type, { size, headerSize }) {
    metadataBytes += size;
    const preview = sliceToAscii(u8, pos + headerSize, size - headerSize, 24576);
    scannedText += "\n" + type + " " + preview;
    chunks.push({
      type: `MP4:${type}`,
      bytes: size,
      preview: preview.replace(/[^\x20-\x7e]+/g, " ").trim().slice(0, 140),
    });
  }

  function walkBoxes(start, end, depth = 0) {
    let pos = start;
    while (pos + 8 <= end) {
      const box = readBox(pos, end);
      if (!box) break;
      const type = ASCII_DECODER.decode(u8.subarray(pos + 4, pos + 8));
      if (MP4_METADATA_BOXES.has(type)) {
        addMetadata(pos, type, box);
      } else if (["moov", "trak", "mdia"].includes(type) && depth < 2) {
        walkBoxes(pos + box.headerSize, pos + box.size, depth + 1);
      }
      pos += box.size;
    }
  }

  if (sampledText === null) {
    walkBoxes(0, u8.length, 0);
  } else {
    // A sample can start inside mdat or omit part of moov. Find complete metadata boxes within it.
    const boxTypes = /udta|meta|uuid|c2pa|jumb/g;
    for (let match; (match = boxTypes.exec(sampledText));) {
      const pos = match.index - 4;
      if (pos < 0) continue;
      const box = readBox(pos, u8.length, false);
      if (!box) continue;
      addMetadata(pos, match[0], box);
      boxTypes.lastIndex = pos + box.size;
    }
  }
  return { chunks, metadataBytes, scannedText };
}

export async function inspectMediaBuffer(buffer, name = "file", mime = "") {
  const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const format = detectFormat(u8, mime, name);
  let parsed = { chunks: [], metadataBytes: 0, scannedText: "" };

  const provenance = createProvenance();
  if (format === "PNG") parsed = await parsePng(u8, provenance);
  else if (format === "JPEG") parsed = parseJpeg(u8, provenance);
  else if (format === "WEBP") parsed = parseWebp(u8, provenance);
  else if (format === "MP4" || format === "MOV") parsed = parseMp4(u8);
  else {
    // Generic bounded scan of first & last 128KB
    const head = sliceToAscii(u8, 0, Math.min(u8.length, 131072));
    const tail = u8.length > 131072 ? sliceToAscii(u8, Math.max(0, u8.length - 131072), 131072) : "";
    parsed.scannedText = head + "\n" + tail;
  }

  return buildReport(name, format, u8.length, parsed, provenance.report());
}

function buildReport(name, format, sizeBytes, parsed, provenance = { sources: [], evidence: [] }) {
  const aiSignals = [];
  for (const pat of AI_SIGNATURE_PATTERNS) {
    if (pat.regex.test(parsed.scannedText)) {
      aiSignals.push({ id: pat.id, label: pat.label, severity: pat.severity });
    }
  }

  if (provenance.sources.length && !aiSignals.some(s => ["other_ai", "google_ai"].includes(s.id))) {
    aiSignals.push({ id: "generator", label: "AI Generator Metadata", severity: "high" });
  }
  const hasC2PA = aiSignals.some((s) => s.id === "c2pa");
  const hasSynthIDTag = aiSignals.some((s) => s.id === "synthid" || s.id === "google_ai");
  const hasExif = parsed.chunks.some((c) => /exif/i.test(c.type)) || /\bExif\b/.test(parsed.scannedText);
  const hasXmp = parsed.chunks.some((c) => /xmp|itxt/i.test(c.type)) || /adobe\.com\/xap|xmpmeta/i.test(parsed.scannedText);
  const hasGps = /GPSLatitude|GPSLongitude|GPSInfo/i.test(parsed.scannedText);

  let riskLevel = "clean";
  if (aiSignals.length > 0) riskLevel = "high";
  else if (parsed.chunks.length > 0 || hasExif || hasXmp || hasGps) riskLevel = "medium";

  return {
    name,
    format,
    sizeBytes,
    metadataBytes: parsed.metadataBytes,
    chunkCount: parsed.chunks.length,
    chunks: parsed.chunks,
    aiSignals,
    provenance,
    hasC2PA,
    hasSynthIDTag,
    hasExif,
    hasXmp,
    hasGps,
    riskLevel,
  };
}

export async function inspectFile(file) {
  const name = file.name || "media";
  const mime = file.type || "";
  const isVideo = mime.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(name);
  if (!isVideo || file.size <= 2 * VIDEO_SAMPLE_BYTES) {
    return inspectMediaBuffer(await file.arrayBuffer(), name, mime);
  }

  const head = new Uint8Array(await file.slice(0, VIDEO_SAMPLE_BYTES).arrayBuffer());
  const tail = new Uint8Array(await file.slice(file.size - VIDEO_SAMPLE_BYTES, file.size).arrayBuffer());
  const headFormat = detectFormat(head, mime, name);
  const format = headFormat === "VIDEO" ? detectFormat(tail, mime, name) : headFormat;
  const parsed = { chunks: [], metadataBytes: 0, scannedText: "" };
  for (const sample of [head, tail]) {
    const text = ASCII_DECODER.decode(sample);
    parsed.scannedText += "\n" + text;
    if (format === "MP4" || format === "MOV") {
      const boxes = parseMp4(sample, text);
      parsed.chunks = parsed.chunks.concat(boxes.chunks);
      parsed.metadataBytes += boxes.metadataBytes;
      parsed.scannedText += boxes.scannedText;
    }
  }
  return buildReport(name, format, file.size, parsed);
}

/**
 * Helper to inject real PNG tEXt/iTXt chunks (with valid CRC32) into a PNG Uint8Array
 * so our demo can carry sample AI metadata and a TIFF EXIF field
 * that the binary inspector detects before cleaning and verifies as 0 after cleaning.
 */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(typeStr, payload) {
  const enc = new TextEncoder();
  const typeBytes = enc.encode(typeStr);
  const dataBytes = typeof payload === "string" ? enc.encode(payload) : payload;
  const chunk = new Uint8Array(12 + dataBytes.length);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, dataBytes.length, false);
  chunk.set(typeBytes, 4);
  chunk.set(dataBytes, 8);
  const crcInput = chunk.subarray(4, 8 + dataBytes.length);
  dv.setUint32(8 + dataBytes.length, crc32(crcInput), false);
  return chunk;
}
