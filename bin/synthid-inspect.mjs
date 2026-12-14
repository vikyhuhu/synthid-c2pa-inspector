#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { inspectMediaBuffer } from "../src/inspector.js";
import { stripMetadataBytes } from "../src/stripper.js";

function usage() {
  console.log(`synthid-inspect — Zero-dependency C2PA, IPTC, EXIF & AI Provenance Inspector

Usage:
  synthid-inspect <file> [--json] [--strip <output-file>]

Examples:
  synthid-inspect photo.png
  synthid-inspect clip.mp4 --json
  synthid-inspect photo.png --strip photo-clean.png

Online GUI (local browser tool, Gemini/Nano Banana lossless sparkle removal & verified Deep SynthID):
  https://synthidcleaner.com/`);
}

const args = process.argv.slice(2);
if (!args.length || args.includes("-h") || args.includes("--help")) {
  usage();
  process.exit(0);
}

const asJson = args.includes("--json");
const stripIdx = args.indexOf("--strip");
const stripOut = stripIdx >= 0 ? args[stripIdx + 1] : null;
const filePath = args.find((a, i) => !a.startsWith("-") && i !== stripIdx + 1);

if (!filePath) {
  console.error("Error: missing input file path.");
  process.exit(1);
}

const raw = await fs.readFile(filePath);
const u8 = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
const before = await inspectMediaBuffer(u8, path.basename(filePath));

let stripResult = null;
if (stripOut) {
  const cleaned = stripMetadataBytes(u8);
  if (!cleaned) {
    console.error(`Error: lossless binary strip supports PNG, JPEG, and WebP (got ${before.format}).`);
    process.exit(2);
  }
  await fs.writeFile(stripOut, cleaned);
  const after = await inspectMediaBuffer(cleaned, path.basename(stripOut));
  stripResult = {
    output: stripOut,
    beforeMetadataBytes: before.metadataBytes,
    afterMetadataBytes: after.metadataBytes,
    beforeSizeBytes: before.sizeBytes,
    afterSizeBytes: after.sizeBytes,
  };
}

if (asJson) {
  console.log(JSON.stringify({ report: before, strip: stripResult }, null, 2));
  process.exit(0);
}

console.log(`File:          ${before.name} (${before.format}, ${before.sizeBytes.toLocaleString()} B)`);
console.log(`Risk Level:    ${before.riskLevel.toUpperCase()}`);
console.log(`Metadata:      ${before.metadataBytes.toLocaleString()} B across ${before.chunkCount} chunk(s)`);
console.log(`C2PA Manifest: ${before.hasC2PA ? "YES" : "No"}`);
console.log(`EXIF / XMP:    EXIF=${before.hasExif ? "YES" : "No"}, XMP=${before.hasXmp ? "YES" : "No"}, GPS=${before.hasGps ? "YES" : "No"}`);
console.log(`AI Sources:    ${before.provenance?.sources?.length ? before.provenance.sources.join(", ") : "None detected in metadata"}`);
console.log(`AI Signals:    ${before.aiSignals.length ? before.aiSignals.map((s) => s.label).join(" | ") : "None"}`);
console.log(`Note:          Metadata inspection cannot read invisible pixel/audio SynthID — verify pixel/audio watermarks in Google Gemini Verify AI.`);

if (stripResult) {
  console.log(`\nStripped → ${stripResult.output}`);
  console.log(`Metadata Bytes: ${stripResult.beforeMetadataBytes} B → ${stripResult.afterMetadataBytes} B`);
}
