// Unverified, embedded attribution only. Never infer a generator from filenames,
// free-form prompts, pixel data or the presence of a C2PA manifest alone.
const GENERATORS = [
  ["Google Gemini / Imagen", /\b(?:gemini|imagen|google (?:generative )?ai)\b/i],
  ["OpenAI ChatGPT / DALL·E", /\b(?:openai|chatgpt|dall[-·• .]?e)\b/i],
  ["Adobe Firefly", /\bfirefly\b/i],
  ["Midjourney", /\bmidjourney\b/i],
  ["Flux / Black Forest Labs", /\b(?:flux(?:[. -]?\d+)?|black forest labs)\b/i],
  ["Stable Diffusion / ComfyUI", /\b(?:stable[ -]?diffusion|comfyui|automatic1111|sdxl|invokeai|fooocus)\b/i],
];
const utf8 = new TextDecoder();
const latin = new TextDecoder("latin1");

function exifSoftware(bytes) {
  const start = bytes[0] === 69 && latin.decode(bytes.subarray(0, 6)) === "Exif\0\0" ? 6 : 0;
  const data = new DataView(bytes.buffer, bytes.byteOffset + start, bytes.length - start);
  if (data.byteLength < 8) return;
  const little = data.getUint16(0) === 0x4949;
  if ((!little && data.getUint16(0) !== 0x4d4d) || data.getUint16(2, little) !== 42) return;
  const offset = data.getUint32(4, little);
  if (offset < 8 || offset + 2 > data.byteLength) return;
  const count = data.getUint16(offset, little);
  for (let i = 0; i < count; i++) {
    const pos = offset + 2 + i * 12;
    if (pos + 12 > data.byteLength) break;
    if (data.getUint16(pos, little) !== 0x131 || data.getUint16(pos + 2, little) !== 2) continue;
    const size = data.getUint32(pos + 4, little);
    const at = size <= 4 ? pos + 8 : data.getUint32(pos + 8, little);
    if (size && at + size <= data.byteLength) return latin.decode(bytes.subarray(start + at, start + at + Math.min(160, size))).split("\0")[0];
  }
}

// Read only definite-length CBOR text values in C2PA claim/action maps.
// Do not deserialize arbitrary assertions or follow external references.
function cborText(bytes, pos) {
  const head = bytes[pos++];
  if (head < 0x60 || head > 0x79 || head === undefined) return;
  let length = head - 0x60;
  if (length === 24) length = bytes[pos++];
  else if (length === 25) length = (bytes[pos++] << 8) | bytes[pos++];
  if (!length || length > 1024 || pos + length > bytes.length) return;
  return utf8.decode(bytes.subarray(pos, pos + length));
}

function readClaimFields(bytes, add) {
  const text = latin.decode(bytes);
  for (const match of text.matchAll(/claim_generator_info|claim_generator|softwareAgent|digitalSourceType|action/g)) {
    const field = match[0];
    if (bytes[match.index - 1] !== 0x60 + field.length) continue;
    let pos = match.index + field.length;
    if (bytes[pos] >= 0x81 && bytes[pos] <= 0x97) pos++; // claim_generator_info array
    if (bytes[pos] >= 0xa1 && bytes[pos] <= 0xb7) {
      const name = text.slice(pos, pos + 256).indexOf("dname");
      if (name < 0) continue;
      pos += name + 5;
    }
    add(field, cborText(bytes, pos));
  }
}

export function createProvenance() {
  const sources = new Set();
  const evidence = [];
  let remaining = 512 * 1024;

  function scan(chunk, raw, pngText) {
    if (!remaining || evidence.length >= 24) return;
    const bytes = raw.subarray(0, remaining);
    remaining -= bytes.length;
    function add(field, rawValue) {
      const value = rawValue?.replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, 160);
      if (!value || evidence.length >= 24 || evidence.some(e => e.field === field && e.value === value)) return;
      if (!/^(?:digitalSourceType|action)$/i.test(field)) {
        for (const [label, pattern] of GENERATORS) if (pattern.test(value)) sources.add(label);
      }
      evidence.push({ chunk, field, value });
    }
    if (/EXIF/i.test(chunk)) add("Software", exifSoftware(bytes));
    if (/IPTC/.test(chunk)) {
      // IPTC IIM 2:65 Originating Program
      for (let i = 0; i + 5 <= bytes.length; i++) {
        if (bytes[i] !== 0x1c || bytes[i + 1] !== 2 || bytes[i + 2] !== 65) continue;
        const size = (bytes[i + 3] << 8) | bytes[i + 4];
        if (size <= 160 && i + 5 + size <= bytes.length) add("OriginatingProgram", utf8.decode(bytes.subarray(i + 5, i + 5 + size)));
      }
    }
    let text = utf8.decode(bytes);
    if (/caBX|C2PA/i.test(chunk)) readClaimFields(bytes, add);
    if (pngText) {
      const { key, value } = pngText;
      if (/^(?:software|generator|creatorTool|model|claim_generator|digitalSourceType|action)$/i.test(key)) add(key, value);
      const node = value.match(/"(?:class_type|type)"\s*:\s*"(KSampler|CheckpointLoaderSimple|CLIPTextEncode)"/);
      if (/^(?:workflow|prompt)$/i.test(key) && node) {
        add(key, "ComfyUI · " + node[1]);
      }
      if (/^parameters$/i.test(key) && /(?:^|\n)Steps: \d+, Sampler: /i.test(value)) add(key, "Stable Diffusion · Steps, Sampler");
      if (!/xmp|c2pa|content credentials/i.test(key)) return;
      text = value;
    }
    // XMP attributes/elements and JSON assertions. Keep the actual field name
    // and value, including multiple tools from a creation/editing chain.
    for (const match of text.matchAll(/\b(claim_generator_info|claim_generator|softwareAgent|CreatorTool|Software|digitalSourceType|action)\b["']?\s*(?:[:=]\s*(?:\[?\s*\{\s*"name"\s*:\s*)?["']?|>)([^"'<>}\x00-\x1f]{1,160})/gi)) {
      add(match[1], match[2]);
    }
  }
  return { scan, report: () => ({ sources: [...sources], evidence }) };
}
