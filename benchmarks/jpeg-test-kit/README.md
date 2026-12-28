# Can a browser remove GPS from 100 JPEGs offline?

This is a first-party test by the maintainer of SynthIDCleaner. It tests a browser build of the metadata tool on 2026-12-28. The GitHub inspector and the browser tool are separate implementations. This kit has no account dependency. Do not submit private files.

## Reproduce with a browser

1. Extract `jpeg-privacy.zip` into a new folder called `inputs`. Expect 100 files, chart-001.jpg through chart-100.jpg. Use these generated charts, with fictional camera names, dates and zero coordinates, in place of personal photos.
2. Load the metadata tool at https://synthidcleaner.com/ai-metadata-remover/ while online. The production version may differ from the tested build. Wait for the picker, disconnect, then select the 100 individual JPEGs together. Do not select the ZIP.
3. Download the free ZIP. Restore your connection after the download. No login or cloud processing is needed. Keep the archive intact for the verifier.
4. Use Python 3 with Pillow installed. Run the following commands in this folder. Use the exact input JPEGs from the archive for digest comparisons.

```sh
python3 -m zipfile -e jpeg-privacy.zip inputs
python3 verify.py example-output.zip > reference.csv
python3 verify.py /path/to/your-download.zip > checked.csv
diff -u jpeg-privacy.csv checked.csv
```

The verifier exits with an error for a missing, duplicate or unexpected entry, a corrupt ZIP entry, missing test tags on the source files, retained EXIF, changed size or unequal decoded RGB bytes. It reads the output ZIP without extracting files. Use trusted local archives only and leave Python assertions enabled. The CSV lists full-file and decoded RGB SHA-256 digests separately. Comparing the ZIP file bytes can be misleading because member timestamps can vary. Different JPEG encoders or decoders may produce different values. The key checks are within a before/after pair using the same decoder.

## How we ran it

We used Playwright 1.65.1 with Chromium 159 and WebKit 27.2 on a local build. Each engine got a fresh offline run after page load and a separate simulated online run with a free guest response. All four used the same 100 distinct 320 × 192 JPEGs. Third-party resources, service workers and external connections were blocked. The harness watched HTTP(S) and WebSocket attempts from just before file selection until 1.5 seconds after saving. In that window it recorded zero of either. Local blob URLs are expected. This controlled run does not characterize delayed traffic, third-party scripts or a live session.

All four runs yielded the same 100 CSV records. All 100 exported photos lacked EXIF and retained their dimensions and decoded RGB bytes. No signed credentials, real user photos, generator output, visible marks, videos or invisible watermark strength were tested. The GPS check covers EXIF in the sample images. Other fields, file names, sidecars and visual clues can still reveal a location. The separate 101-file checks used a different synthetic set in each order. The first 100 were included and the skipped file was named. The no-EXIF controls stayed byte-identical.

## Optional developer reproduction

`generate.py` creates a synthetic set in `inputs/` and may overwrite files there. Use a fresh scratch directory and Pillow 13.0.0. `run.cjs` requires a locally built browser site with the same route and DOM, Node, Playwright and both browser engines. Run `node run.cjs /path/to/dist` beside the inputs. No site build is included. These files let someone with the matching build repeat the controlled run. For an independent check without a site build, use the supplied input archive, sample output and Python verifier above.
