import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { inspectMediaBuffer } from "../src/inspector.js";
import { stripMetadataBytes } from "../src/stripper.js";

function makePngChunk(type, payload) {
  const typeBytes = Buffer.from(type, "ascii");
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, "utf8");
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  typeBytes.copy(out, 4);
  data.copy(out, 8);
  return out;
}

function buildSampleAiPng() {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = makePngChunk("IHDR", Buffer.alloc(13));
  const cabx = makePngChunk("caBX", "jumb c2pa.actions trainedAlgorithmicMedia Google Gemini");
  const text = makePngChunk("tEXt", "Software\0Google Imagen");
  const idat = makePngChunk("IDAT", Buffer.from([1, 2, 3, 4]));
  const iend = makePngChunk("IEND", Buffer.alloc(0));
  return Buffer.concat([sig, ihdr, cabx, text, idat, iend]);
}

test("inspectMediaBuffer detects C2PA/IPTC signals and stripMetadataBytes removes them to 0 B", async () => {
  const sample = buildSampleAiPng();
  const before = await inspectMediaBuffer(sample, "gemini-test.png");
  assert.equal(before.format, "PNG");
  assert.equal(before.hasC2PA, true);
  assert.ok(before.metadataBytes > 0);
  assert.equal(before.riskLevel, "high");

  const stripped = stripMetadataBytes(sample);
  assert.ok(stripped && stripped.byteLength < sample.byteLength);
  const after = await inspectMediaBuffer(stripped, "gemini-clean.png");
  assert.equal(after.metadataBytes, 0);
  assert.equal(after.hasC2PA, false);
  assert.equal(after.riskLevel, "clean");
});

test("CLI outputs structured JSON and strips metadata cleanly", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sc-cli-test-"));
  const inFile = path.join(tmpDir, "in.png");
  const outFile = path.join(tmpDir, "out.png");
  try {
    await fs.writeFile(inFile, buildSampleAiPng());
    const stdout = execFileSync(
      process.execPath,
      [path.resolve("bin/synthid-inspect.mjs"), inFile, "--strip", outFile, "--json"],
      { encoding: "utf8" }
    );
    const parsed = JSON.parse(stdout);
    assert.equal(parsed.report.hasC2PA, true);
    assert.equal(parsed.strip.afterMetadataBytes, 0);
    assert.ok(parsed.strip.beforeMetadataBytes > 0);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
