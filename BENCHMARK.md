# Controlled SynthID & C2PA Verification Benchmark (December 2026)

This document publishes transparent, same-day positive-control test results comparing common metadata/pixel transformations against **Google Gemini Verify AI** (Google's proprietary SynthID detector) and deterministic binary container audits.

> **Interactive browser tools & GPU pipeline**: [SynthIDCleaner.com](https://synthidcleaner.com/) · [SynthID Checker](https://synthidcleaner.com/synthid-checker/) · [Nano Banana Watermark Remover](https://synthidcleaner.com/nano-banana-watermark-remover/) · [Veo Watermark Remover](https://synthidcleaner.com/veo-watermark-remover/) · [AI Metadata & C2PA Remover](https://synthidcleaner.com/ai-metadata-remover/)

---

## 1. Methodology & Positive Controls

Every test below followed a strict same-day control protocol:

1. **Positive control**: Verify the unmodified original asset in **Google Gemini Verify AI** on the same day to confirm it returns **Detected**.
2. **Binary container audit**: Inspect C2PA (`caBX` / `JUMBF`), IPTC `DigitalSourceType`, EXIF, XMP, and GPS bytes before and after processing using `synthid-inspect` (in this repository).
3. **Post-processing verification**: Submit the processed output to the same detector on the same day and record both the detection outcome and perceptual fidelity (PSNR).

---

## 2. Image SynthID & Metadata Results (Dec 10–12, 2026)

| Method Tested | C2PA / EXIF Remaining | Visual Fidelity (PSNR) | Google Gemini Verify AI Result (vs. Same-Day Positive Control) | Notes |
|---|---:|---:|---|---|
| **Original Gemini / Imagen / Nano Banana export** | Up to 21.4 KB | Reference | **Detected (3 / 3)** | Positive control |
| **Container metadata strip only (`--strip`)** | **0 B** | Lossless (∞ dB) | **Still Detected** | Strips C2PA/IPTC/EXIF deterministically; does not touch pixels |
| **Phone screenshot / JPEG re-compression** | 0 B (or new device EXIF) | Lower sharpness | **Still Detected** | Pixel-domain SynthID survives standard compression & cropping |
| **Browser Gaussian noise / color jitter** | 0 B | Degraded | **Still Detected (100% fail)** | Fails against Google Verify AI before image quality collapses |
| **Pure `sd-vae-ft-mse` (1× or 2× VAE round-trip)** | 0 B | ~29–31 dB | **Still Detected (100% fail)** | VAE encode/decode alone does not clear SynthID frequency carriers |
| **Reverse-Alpha 48×48 / 96×96 corner restoration** | **0 B** | ~47.7 dB (1:1) | Visible sparkle removed; SynthID unchanged | Solves white sparkle blend mathematically with zero blur or crop |
| **SDXL-Base 1.0 + `sdxl-vae-fp16-fix` + GPU Butterworth-12 high-frequency restoration** | **0 B** | **28.2–30.7 dB** | **Not Detected (3 / 3 controlled images)** | Production Deep Image pipeline on [SynthIDCleaner.com](https://synthidcleaner.com/) |

---

## 3. Video + Audio SynthID Results (28.1s Real Veo Clip, Dec 12, 2026)

Test asset: Real **28.1-second Google Veo clip** (673 video frames + 48kHz native soundtrack).

| Method Tested | Visual Frames (673 frames) | Audio Track (0:00–0:28, 48kHz) | Notes |
|---|---|---|---|
| **Original Veo clip (same-day positive control)** | **Detected** | **Detected** | Confirmed positive on both picture & sound |
| **Corner mask fill + MP4 re-encode only** | Corner removed; SynthID unknown/retained | Original audio preserved (still detected) | Fast visual badge removal only |
| **Early audio scrub (`0.0%` pitch shift + `>10.5kHz` high-band copy)** | — | **Still Detected (`0:12–0:28`)** | High-frequency copy-back leaked residual audio SynthID |
| **Motion-gated SDXL-Base 1.0 @ 640 + zero-warble `+2.8%` frequency shift + `aphaser` + `24k Opus` bottleneck** | **Not Detected (1 / 1 clip)** | **Not Detected (0:00–0:28 full track)** | Production Deep Video pipeline on [Veo Watermark Remover](https://synthidcleaner.com/veo-watermark-remover/) |

---

## 4. Honest Technical Boundaries & Ethical Use

- **Metadata vs. invisible watermarks**: Binary container metadata (`C2PA`, `IPTC`, `EXIF`, `XMP`, `GPS`) can be audited and stripped with **100% deterministic verification** (`0 B` on binary re-scan). Invisible pixel/audio SynthID can only be checked by Google's proprietary detector.
- **No blanket guarantees**: Watermark detectors evolve continuously and outcomes vary by image texture, clip motion, and audio mix. Always verify your own original and output independently in Google Gemini Verify AI on the same day.
- **Compliance**: Use metadata and watermark tools strictly on media you own or have rights to edit, and follow platform AI disclosure requirements (YouTube, TikTok, Instagram, and local regulations).
