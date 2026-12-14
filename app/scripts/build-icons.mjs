#!/usr/bin/env node
// Builds the full Tauri icon set for Sybyl from three source SVGs.
// Each output size uses the variant that reads best at that pixel size:
//   icon-small.svg   up to 24 px
//   icon-medium.svg  25 to 64 px
//   icon-large.svg   above 64 px
//
// Usage (from app/):  npm run icons
//
// Do not run `tauri icon` on the desktop icons after this: it would
// overwrite the small variants with downscaled copies of a single image.
// The mobile CI jobs still run it, but only to fill gen/android and gen/ios.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.resolve(here, "../src-tauri/icons");
const srcDir = path.join(iconsDir, "source");

const SOURCES = {
  small: await readFile(path.join(srcDir, "icon-small.svg"), "utf8"),
  medium: await readFile(path.join(srcDir, "icon-medium.svg"), "utf8"),
  large: await readFile(path.join(srcDir, "icon-large.svg"), "utf8"),
};

function variantFor(px) {
  if (px <= 24) return "small";
  if (px <= 64) return "medium";
  return "large";
}

// Styles:
//   "tile"  rounded tile, edge to edge (Windows, Linux, generic PNGs)
//   "mac"   rounded tile inside Apple's icon grid (824 of 1024, centred)
//   "ios"   full-bleed square, no corners, no transparency (iOS masks it)
function styledSvg(px, style) {
  let svg = SOURCES[variantFor(px)];
  if (style === "ios") {
    svg = svg.replace(/(<rect id="tile"[^>]*?)rx="[\d.]+"/, '$1rx="0"');
  }
  if (style === "mac") {
    const s = 824 / 1024;
    const o = (512 * (1 - s)) / 2;
    svg = svg
      .replace(/<rect id="tile"/, `<g transform="translate(${o} ${o}) scale(${s})"><rect id="tile"`)
      .replace(/<\/svg>\s*$/, "</g></svg>");
  }
  return svg;
}

async function png(px, style = "tile") {
  const svg = Buffer.from(styledSvg(px, style));
  let img = sharp(svg, { density: 144 * Math.max(1, px / 512) }).resize(px, px);
  if (style === "ios") img = img.flatten({ background: "#17181c" });
  return img.png().toBuffer();
}

async function out(rel, buf) {
  const file = path.join(iconsDir, rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, buf);
  console.log("wrote", rel);
}

// ICO with embedded PNG images (supported since Windows Vista).
async function ico(sizes) {
  const images = await Promise.all(sizes.map((s) => png(s)));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const dir = Buffer.alloc(16 * images.length);
  let offset = 6 + dir.length;
  images.forEach((data, i) => {
    const s = sizes[i];
    const e = i * 16;
    dir.writeUInt8(s >= 256 ? 0 : s, e);
    dir.writeUInt8(s >= 256 ? 0 : s, e + 1);
    dir.writeUInt8(0, e + 2);
    dir.writeUInt8(0, e + 3);
    dir.writeUInt16LE(1, e + 4);
    dir.writeUInt16LE(32, e + 6);
    dir.writeUInt32LE(data.length, e + 8);
    dir.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, dir, ...images]);
}

// ICNS with embedded PNG images. Pixel size decides the variant,
// so 16@2x (32 px) uses the medium artwork.
async function icns() {
  const entries = [
    ["icp4", 16], ["icp5", 32], ["icp6", 64],
    ["ic07", 128], ["ic08", 256], ["ic09", 512], ["ic10", 1024],
    ["ic11", 32], ["ic12", 64], ["ic13", 256], ["ic14", 512],
  ];
  const chunks = [];
  for (const [type, px] of entries) {
    const data = await png(px, "mac");
    const head = Buffer.alloc(8);
    head.write(type, 0, "ascii");
    head.writeUInt32BE(data.length + 8, 4);
    chunks.push(head, data);
  }
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(8);
  head.write("icns", 0, "ascii");
  head.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([head, body]);
}

// Files listed in tauri.conf.json
await out("32x32.png", await png(32));
await out("64x64.png", await png(64));
await out("128x128.png", await png(128));
await out("128x128@2x.png", await png(256));
// icon.png is the input of `tauri icon` in the mobile CI jobs, so it stays
// a full-bleed opaque square: iOS and Android apply their own corner masks.
await out("icon.png", await png(1024, "ios"));
await out("icon.ico", await ico([16, 24, 32, 48, 64, 128, 256]));
await out("icon.icns", await icns());

// Windows Store tiles
for (const s of [30, 44, 71, 89, 107, 142, 150, 284, 310]) {
  await out(`Square${s}x${s}Logo.png`, await png(s));
}
await out("StoreLogo.png", await png(50));

// iOS
const ios = [
  ["AppIcon-20x20@1x.png", 20], ["AppIcon-20x20@2x.png", 40], ["AppIcon-20x20@2x-1.png", 40], ["AppIcon-20x20@3x.png", 60],
  ["AppIcon-29x29@1x.png", 29], ["AppIcon-29x29@2x.png", 58], ["AppIcon-29x29@2x-1.png", 58], ["AppIcon-29x29@3x.png", 87],
  ["AppIcon-40x40@1x.png", 40], ["AppIcon-40x40@2x.png", 80], ["AppIcon-40x40@2x-1.png", 80], ["AppIcon-40x40@3x.png", 120],
  ["AppIcon-60x60@2x.png", 120], ["AppIcon-60x60@3x.png", 180],
  ["AppIcon-76x76@1x.png", 76], ["AppIcon-76x76@2x.png", 152],
  ["AppIcon-83.5x83.5@2x.png", 167], ["AppIcon-512@2x.png", 1024],
];
for (const [name, px] of ios) await out(`ios/${name}`, await png(px, "ios"));
