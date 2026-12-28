# synthid-c2pa-inspector

Zero-dependency Node.js CLI and library to **inspect and losslessly strip C2PA Content Credentials, IPTC AI tags, EXIF, XMP, and GPS metadata** from PNG, JPEG, WebP, and MP4/MOV files — accompanied by our **controlled Google Gemini Verify AI SynthID benchmark**.

> Need a browser GUI with **lossless 48×48 / 96×96 Gemini & Nano Banana reverse-alpha sparkle removal** or **GPU Deep SynthID cleanup**?
> - Web App: [SynthIDCleaner.com](https://synthidcleaner.com/)
> - Online Binary Inspector: [SynthID Checker](https://synthidcleaner.com/synthid-checker/)
> - Nano Banana & Pro Sparkle Cleaner: [Nano Banana Watermark Remover](https://synthidcleaner.com/nano-banana-watermark-remover/)
> - Google Veo 3 & Veo 2 Video Cleaner: [Veo Watermark Remover](https://synthidcleaner.com/veo-watermark-remover/)
> - Dedicated Metadata Guide: [AI Metadata & C2PA Remover](https://synthidcleaner.com/ai-metadata-remover/)
- Published Verify AI Test Records & CSV: [SynthID Removal Benchmarks](https://synthidcleaner.com/benchmarks/)
- Pay-Once Comparison: [RemoveSynthID.io Alternatives](https://synthidcleaner.com/removesynthid-alternative/)
- Chrome Extension (100% Offline Local Cleaner): [Chrome Web Store](https://chromewebstore.google.com/detail/synthidcleaner-%E2%80%94-gemini-n/ogjfnlpkmggpggjmpcdjodchdjkdcbmf)

---

## Why This Repo Exists

Most "AI watermark removers" blur together three completely different layers:

1. **Visible corner marks** (Gemini / Nano Banana sparkle, Veo corner wordmark)
2. **Container metadata** (`C2PA` JUMBF/`caBX` manifests, `IPTC DigitalSourceType`, `EXIF`, `XMP`, `GPS`)
3. **Invisible pixel & audio SynthID** embedded by Google DeepMind

> **Late-2026 note on Google Gemini's "Media Watermark" toggle**: Turning off Gemini's visible Media Watermark setting only hides the *visible* corner sparkle on eligible new generations. It does not clean previously downloaded files, and Google still embeds invisible pixel-level SynthID with no official off switch.

This open-source toolkit gives developers a **transparent, offline, deterministic** way to inspect and strip Layer 2 without re-compressing pixels, plus reproducible benchmark findings on what actually fails vs. passes against Google's own Verify AI detector for Layer 3 (see [`BENCHMARK.md`](./BENCHMARK.md)).

---

## Quick Start (Node.js 20+, Zero Dependencies)

```bash
git clone https://github.com/vikyhuhu/synthid-c2pa-inspector.git
cd synthid-c2pa-inspector

# Inspect an image or MP4 video locally
node bin/synthid-inspect.mjs path/to/image.png

# Machine-readable JSON output
node bin/synthid-inspect.mjs path/to/image.png --json

# Losslessly strip C2PA / IPTC / EXIF / XMP / GPS (PNG, JPEG, WebP) without re-encoding pixels
node bin/synthid-inspect.mjs path/to/image.png --strip path/to/clean.png
```

### Example Output

```text
File:          gemini-export.png (PNG, 1,482,910 B)
Risk Level:    HIGH
Metadata:      21,412 B across 3 chunk(s)
C2PA Manifest: YES
EXIF / XMP:    EXIF=No, XMP=YES, GPS=No
AI Sources:    Google Gemini / Imagen
AI Signals:    C2PA Content Credentials (JUMBF) | IPTC Algorithmic Media Tag
Note:          Metadata inspection cannot read invisible pixel/audio SynthID — verify pixel/audio watermarks in Google Gemini Verify AI.

Stripped → clean.png
Metadata Bytes: 21412 B → 0 B
```

---

## Programmatic API

```js
import fs from "node:fs/promises";
import { inspectMediaBuffer } from "./src/inspector.js";
import { stripMetadataBytes } from "./src/stripper.js";

const buf = await fs.readFile("photo.png");
const report = await inspectMediaBuffer(buf, "photo.png");
console.log(report.hasC2PA, report.metadataBytes, report.provenance.sources);

const stripped = stripMetadataBytes(buf);
if (stripped) await fs.writeFile("photo-clean.png", stripped);
```

---

## Offline JPEG privacy test

[Reproduce the 100-photo test](benchmarks/jpeg-test-kit/) with synthetic JPEGs, a reference ZIP, per-file checksums and a Python verifier. The test covers EXIF removal and decoded RGB equality in the SynthIDCleaner browser tool. It does not evaluate this CLI or watermark detection.

## Summary of Controlled Google Verify AI Benchmark

Full table and methodology in [`BENCHMARK.md`](./BENCHMARK.md):

| Approach | C2PA / EXIF Remaining | Google Verify AI (vs. Same-Day Positive Control) |
|---|---:|---|
| Metadata strip (`--strip`) / Screenshot / Noise / Pure `sd-vae-ft-mse` | 0 B | **Still Detected** |
| Reverse-Alpha 48×48 / 96×96 corner restoration | 0 B | Visible sparkle removed losslessly; invisible SynthID unchanged |
| **SDXL-Base 1.0 + `sdxl-vae-fp16-fix` + GPU Butterworth-12** ([Web App](https://synthidcleaner.com/)) | **0 B** | **Not Detected (3 / 3 controlled images, 28.2–30.7 dB PSNR)** |
| **Motion-gated SDXL + zero-warble audio scrub** ([Veo Cleaner](https://synthidcleaner.com/veo-watermark-remover/)) | **0 B** | **Not Detected (28.1s real Veo clip: 673 frames + 48kHz audio)** |

*Results vary by file and detectors evolve continuously. Always verify important files independently in Google Gemini Verify AI.*

---

---

## 2026 Pay-Once SynthID Services Snapshot (Public Terms Verified Dec 20, 2026)

Full first-party same-day positive-control test records and downloadable CSV are published at [synthidcleaner.com/benchmarks/](https://synthidcleaner.com/benchmarks/) (*small first-party sample `n = 4`; results describe tested files on the recorded dates and do not establish a universal pass rate across all files or future detector updates*).

| Service | Free Local / No-Login | Effective Cost / Full Image (Entry One-Time Pack) | Video & Audio SynthID | Retention / Privacy (Public Terms) |
| :--- | :--- | :--- | :--- | :--- |
| **[SynthIDCleaner](https://synthidcleaner.com/)** ([Alternatives breakdown](https://synthidcleaner.com/removesynthid-alternative/)) | Unlimited offline local cleaner & C2PA checker + 1 free Deep Image / 5s Video | `$0.14/img` (`$6.99 / 50 cr`, `$0.07/img` in 5+ batches; active pack offers on `/pricing/`) | Images, Veo Video (up to 30s), Audio (up to 180s) | Offline local + ephemeral GPU memory processing; 7-day refund |
| **SynthIDX** | Login required (100 free cr = 1 full image) | `$0.345/img` first order (`$6.90 / 20 imgs`), `$0.495/img` repeat (`$9.90 / 20 imgs`) | Images only (`llms.txt`: does not clean video or audio) | Stored up to 30 days; results published as public unauthenticated links |
| **RemoveSynthID.com** | 1 image/day | `$0.20/img` (`$3 / 15 cr`, `$0.10/img` batch) | Video charged at 12 cr/sec | Cloud processing |
| **Delete SynthID** | Google login required (3 free images) | `$1.50–$2.00/img` (`$2 / 1 img`, `$15 / 10 imgs`) | Images only | Stored in Cloudflare R2 with no automatic deletion schedule |

## Run Tests

```bash
npm test
```

## License

MIT © SynthIDCleaner contributors. Use only on media you own or have permission to edit, and follow applicable platform AI disclosure policies.
