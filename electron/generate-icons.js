/**
 * generate-icons.js
 * Run: node generate-icons.js
 *
 * Converts frontend/public/favicon.png → electron/assets/icon.ico (Windows)
 * Requires: npm install sharp png-to-ico  (run once in the electron/ folder)
 *
 * Usage:
 *   cd electron
 *   npm install
 *   node generate-icons.js
 */

const path = require('path');
const fs   = require('fs');

const srcPng = path.resolve(__dirname, '../frontend/public/favicon.png');
const outDir = path.resolve(__dirname, 'assets');

if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

async function main() {
  // --- PNG copy (for Linux / macOS) ---
  const outPng = path.join(outDir, 'icon.png');
  fs.copyFileSync(srcPng, outPng);
  console.log('✓ Copied icon.png to assets/');

  // --- ICO (Windows) ---
  try {
    const sharp = require('sharp');
    const pngToIco = require('png-to-ico');

    // Create multiple sizes for the .ico
    const sizes = [16, 32, 48, 64, 128, 256];
    const buffers = await Promise.all(
      sizes.map(s =>
        sharp(srcPng)
          .resize(s, s, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .png()
          .toBuffer()
      )
    );

    // png-to-ico may export as default or named
    const pngToIcoFn = typeof pngToIco === 'function' ? pngToIco :
                       (pngToIco.default && typeof pngToIco.default === 'function') ? pngToIco.default :
                       pngToIco.pngToIco;
    const icoBuffer = await pngToIcoFn(buffers);
    fs.writeFileSync(path.join(outDir, 'icon.ico'), icoBuffer);
    console.log('✓ Generated icon.ico in assets/');
  } catch (err) {
    console.warn('⚠  Could not generate icon.ico:', err.message);
    console.warn('   Falling back: copying favicon.png as icon.png only.');
    console.warn('   Install deps: npm install sharp png-to-ico');
  }

  console.log('\nDone! Now run: npm run build:win');
}

main().catch(console.error);
