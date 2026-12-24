# Squid Verse

Open `index.html` directly, or serve this folder at `/squid-verse/`. Only the self-contained HTML is needed at runtime. Keep the source with the page in the repository for future edits. No service, CDN, network fetch or build on Pages is required.

## Build on Linux x86-64

Run in this directory with Node.js 24.24.0, npm, curl, GNU coreutils and tar. Compile the scene with [mewhhaha/squid-lang v0.22.0](https://github.com/mewhhaha/squid-lang/releases/download/v0.22.0/squid-0.22.0-linux-x64.tar.gz) and bundle the browser files. The downloaded SDK and node_modules are local build tools.

```sh
set -eu
sdk=$(mktemp -d)
curl -fLsS 'https://github.com/mewhhaha/squid-lang/releases/download/v0.22.0/squid-0.22.0-linux-x64.tar.gz' -o "$sdk/compiler.tar.gz"
echo "e9bdfbba6fba276b8a560150845b49882755ea5ed8e2139cf4983645919755f6  $sdk/compiler.tar.gz" | sha256sum -c -
tar -xzf "$sdk/compiler.tar.gz" -C "$sdk"
"$sdk/squid-0.22.0-linux-x64/bin/squid" build scene.sq scene.wasm
npm install --no-save --ignore-scripts --no-audit --no-fund three@0.174.0 esbuild@0.28.2
node pack.mjs
sha256sum scene.wasm index.html
```

Expected SHA-256 for the original inputs

```
ba2de1e5cd7179a716edb47e950d382244b84c7f4768062509e0f1efa11bc238  scene.wasm
e0ddef5e782a3fae79f08b93669aa73d176cf0e846f9a528dd362fdc1e0ac9b4  index.html
```

## What to edit

* `scene.sq` compiles to `scene.wasm`. Squid computes the descending camera path, bank, body pose and contraction, mantle, fins and ten articulated limb profiles. For the scalar ABI, each arm takes the packed argument 2 × arm index + fraction along its length. The pulse function uses scroll progress as the fraction.
* `view.js` maps native scroll to a fraction between zero and one, passes it to the Wasm exports and uses Three.js to tessellate, shade and draw the scene in WebGL 2. It redraws on demand. Only the scene uses nearest-neighbor display scaling. The drawing buffer uses 1 pixel per CSS pixel on screens below 640 CSS pixels wide and 0.75 otherwise, further capped at 960 pixels wide and 600,000 pixels total. The material shaders apply color patterns and analytic lighting directly. No shadow maps, external textures or postprocessing are used.
* `template.html` holds the accessible navigation, directory, CSS, subset fonts and font licenses. Update the public links there.
* `wide.webp`, `square.webp` and `tall.webp` are opening renders for reduced motion, disabled scripting or unavailable graphics. They are checked-in inputs. To refresh after an art change, open the new page at scroll zero in Chromium at 1440 × 900, 840 × 960 and 390 × 844 respectively. Immediately after the initial draw, in the same animation frame, sample `canvas.toDataURL("image/webp", .94)` at the native drawing buffer size. Save the three WebP images and rerun the packer.
* `pack.mjs` bundles Three.js with its `THREE-LICENSE.txt`, the browser code, WebAssembly bytes and posters into `index.html`. Rerun it after edits. Changes made directly to the generated page will be overwritten.

## Preview

Serve the parent folder with `python3 -m http.server 8080 --bind 127.0.0.1` and visit http://127.0.0.1:8080/squid-verse/. Check the animated camera by scrolling halfway through the first screen. Tab to Projects and press Enter, then use Back to top. With reduced motion enabled, expect a single still hero followed by the same directory.
