// Generate Chrome extension PNG icons from the source SVGs.
//
// Uses macOS-native tools only (no extra npm deps):
//   - qlmanage : rasterize SVG -> high-res PNG (Quick Look)
//   - sips     : downscale to each exact target size
//
// Full artwork (nested arches) is used for the larger sizes; a simplified
// single-arch artwork is used for the small sizes where fine bands collapse.
//
// Run: npm run icons

import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, copyFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/icons');
const tmpDir = resolve(root, '.icon-tmp');

// source SVG -> target PNG sizes (px)
const jobs = [
  { svg: 'branding/icon.svg', sizes: [128, 48] },
  { svg: 'branding/icon-small.svg', sizes: [32, 16] }
];

// High-res master render, then downscale per size. Must match the SVGs'
// intrinsic width/height so qlmanage fills the whole render canvas.
const RENDER_PX = 1024;

function run(cmd, args) {
  execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'] });
}

rmSync(tmpDir, { recursive: true, force: true });
mkdirSync(tmpDir, { recursive: true });
mkdirSync(outDir, { recursive: true });

for (const { svg, sizes } of jobs) {
  const svgPath = resolve(root, svg);
  if (!existsSync(svgPath)) throw new Error(`Missing source SVG: ${svg}`);

  // qlmanage writes "<basename>.png" into the output dir
  run('qlmanage', ['-t', '-s', String(RENDER_PX), '-o', tmpDir, svgPath]);
  const master = resolve(tmpDir, `${svg.split('/').pop()}.png`);
  if (!existsSync(master)) throw new Error(`qlmanage failed to render ${svg}`);

  for (const size of sizes) {
    const out = resolve(outDir, `icon-${size}.png`);
    copyFileSync(master, out);
    // -z H W : resize to exact square; preserves PNG alpha
    run('sips', ['-z', String(size), String(size), out]);
    console.log(`✓ icon-${size}.png  (from ${svg})`);
  }
}

rmSync(tmpDir, { recursive: true, force: true });
console.log(`\nDone. Icons written to public/icons/`);
