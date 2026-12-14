# synthid-c2pa-inspector

Zero-dependency Node.js CLI and library to **inspect and losslessly strip C2PA Content Credentials, IPTC AI tags, EXIF, XMP, and GPS metadata** from PNG, JPEG, WebP, and MP4/MOV files — accompanied by our **controlled Google Gemini Verify AI SynthID benchmark**.

> Need a browser GUI with **lossless 48×48 / 96×96 Gemini & Nano Banana reverse-alpha sparkle removal** or **GPU Deep SynthID cleanup**?
> - Web App: [SynthIDCleaner.com](https://synthidcleaner.com/)
> - Online Binary Inspector: [SynthID Checker](https://synthidcleaner.com/synthid-checker/)
> - Nano Banana & Pro Sparkle Cleaner: [Nano Banana Watermark Remover](https://synthidcleaner.com/nano-banana-watermark-remover/)
> - Google Veo 3 & Veo 2 Video Cleaner: [Veo Watermark Remover](https://synthidcleaner.com/veo-watermark-remover/)
> - Dedicated Metadata Guide: [AI Metadata & C2PA Remover](https://synthidcleaner.com/ai-metadata-remover/)

---

## Why This Repo Exists

Most "AI watermark removers" blur together three completely different layers:

1. **Visible corner marks** (Gemini / Nano Banana sparkle, Veo corner wordmark)
2. **Container metadata** (`C2PA` JUMBF/`caBX` manifests, `IPTC DigitalSourceType`, `EXIF`, `XMP`, `GPS`)
3. **Invisible pixel & audio SynthID** embedded by Google DeepMind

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

## Run Tests

```bash
npm test
```

## License

MIT © SynthIDCleaner contributors. Use only on media you own or have permission to edit, and follow applicable platform AI disclosure policies.
