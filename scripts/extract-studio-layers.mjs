import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const ARTIFACTS = process.env.STUDIO_SOURCE_DIR;
if (!ARTIFACTS) throw Error('Set STUDIO_SOURCE_DIR to the folder containing the source renders.');
const LAYERS_DIR = path.join(ROOT, 'public/images/studio-layers/accessories');
const BASE_PATH = path.join(ROOT, 'public/images/studio-layers/base-mannequin.jpg');
fs.mkdirSync(LAYERS_DIR, { recursive: true });

const W = 896;
const H = 1200;

const findLatest = (prefix) => {
  const files = fs.readdirSync(ARTIFACTS).filter((f) => f.startsWith(prefix) && /\.(jpg|jpeg|png)$/i.test(f));
  if (!files.length) return null;
  files.sort();
  return path.join(ARTIFACTS, files[files.length - 1]);
};

const extractDiffLayer = async ({ id, srcPath, roi, thresholdLow, thresholdHigh, tulleBoost = false, excludeMannequinBody = false }) => {
  const baseObj = await sharp(BASE_PATH).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const baseBuf = baseObj.data;
  const srcBuf = await sharp(srcPath).resize(W, H).ensureAlpha().raw().toBuffer();
  const outBuf = Buffer.alloc(W * H * 4);

  const [rx0, ry0, rx1, ry1] = roi;
  const xMin = Math.round(rx0 * W), xMax = Math.round(rx1 * W);
  const yMin = Math.round(ry0 * H), yMax = Math.round(ry1 * H);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (x < xMin || x > xMax || y < yMin || y > yMax) continue;

      const dr = srcBuf[i] - baseBuf[i];
      const dg = srcBuf[i + 1] - baseBuf[i + 1];
      const db = srcBuf[i + 2] - baseBuf[i + 2];
      const maxChDiff = Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db));
      const eucDiff = Math.sqrt(dr * dr + dg * dg + db * db);
      const lumDiff = (dr + dg + db) / 3;

      let score = eucDiff * 0.78 + maxChDiff * 0.42;

      if (tulleBoost) {
        // Keep bright white tulle & lace; suppress dark compression/arm-edge shadows
        if (lumDiff < -4) score *= 0.25;
        else if (lumDiff > 6) score *= 1.35;
      }

      if (excludeMannequinBody && x > 382 && x < 514 && y > 240 && y < 1100) {
        // Inside center torso/legs behind sheer cathedral veil/cape: keep only clear bright highlights (pearls/lace clasps)
        if (lumDiff < 14) score *= 0.15;
      }

      if (score <= thresholdLow) continue;
      let alpha = Math.min(1, (score - thresholdLow) / (thresholdHigh - thresholdLow));
      if (tulleBoost) alpha = Math.pow(alpha, 1.35);

      const edgeX = Math.min((x - xMin) / (W * 0.015), (xMax - x) / (W * 0.015), 1);
      const edgeY = Math.min((y - yMin) / (H * 0.015), (yMax - y) / (H * 0.015), 1);
      alpha *= Math.max(0, Math.min(edgeX, edgeY));

      // Brighten slightly where translucent white tulle sits over warm backdrop
      outBuf[i] = tulleBoost ? Math.min(255, Math.round(srcBuf[i] * 1.04)) : srcBuf[i];
      outBuf[i + 1] = tulleBoost ? Math.min(255, Math.round(srcBuf[i + 1] * 1.04)) : srcBuf[i + 1];
      outBuf[i + 2] = tulleBoost ? Math.min(255, Math.round(srcBuf[i + 2] * 1.05)) : srcBuf[i + 2];
      outBuf[i + 3] = Math.round(alpha * 255);
    }
  }

  const rawImg = sharp(outBuf, { raw: { width: W, height: H, channels: 4 } });
  const alphaChannel = await rawImg.clone().extractChannel(3).blur(tulleBoost ? 1.4 : 0.7).toBuffer();
  const rgbImg = await rawImg.clone().removeAlpha().toBuffer();

  const outPath = path.join(LAYERS_DIR, `${id}.png`);
  await sharp(rgbImg, { raw: { width: W, height: H, channels: 3 } })
    .joinChannel(alphaChannel, { raw: { width: W, height: H, channels: 1 } })
    .png({ compressionLevel: 9 })
    .toFile(outPath);
  return outPath;
};

const renderSvgLayer = async (id, svgInner) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="tulleG" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.16"/>
        <stop offset="35%" stop-color="#fffdf9" stop-opacity="0.46"/>
        <stop offset="65%" stop-color="#ffffff" stop-opacity="0.54"/>
        <stop offset="100%" stop-color="#f9f5ee" stop-opacity="0.18"/>
      </linearGradient>
      <linearGradient id="silkG" x1="0" x2="1" y1="0" y2="0.4">
        <stop offset="0%" stop-color="#ede4d7" stop-opacity="0.92"/>
        <stop offset="48%" stop-color="#fffdf9" stop-opacity="0.96"/>
        <stop offset="100%" stop-color="#dfd3c3" stop-opacity="0.90"/>
      </linearGradient>
      <radialGradient id="pearlG" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="55%" stop-color="#f5efe5"/>
        <stop offset="100%" stop-color="#cbbba8"/>
      </radialGradient>
      <pattern id="laceP" width="16" height="16" patternUnits="userSpaceOnUse">
        <path d="M8 1 L15 8 L8 15 L1 8 Z" fill="none" stroke="#ffffff" stroke-opacity="0.72" stroke-width="1.2"/>
        <circle cx="8" cy="8" r="2.1" fill="#ffffff" fill-opacity="0.75"/>
        <circle cx="8" cy="1" r="1.0" fill="#ffffff" fill-opacity="0.6"/>
      </pattern>
      <filter id="dropS" x="-20%" y="-20%" width="140%" height="150%">
        <feDropShadow dx="0" dy="3" stdDeviation="3.5" flood-color="#3a2d24" flood-opacity="0.22"/>
      </filter>
    </defs>
    ${svgInner}
  </svg>`;
  const outPath = path.join(LAYERS_DIR, `${id}.png`);
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(outPath);
  return outPath;
};

const run = async () => {
  // 1. Extract the 4 real AI-edited accessory layers with tight waist/tulle calibration
  const extractedSpecs = [
    {
      id: 'crystal-belt',
      srcPath: findLatest('mannequin_crystal_pearl_belt_'),
      roi: [0.422, 0.365, 0.578, 0.425],
      thresholdLow: 22,
      thresholdHigh: 60
    },
    {
      id: 'mikado-bow',
      srcPath: findLatest('sculptural_ivory_mikado_bow_waist_sash_'),
      roi: [0.418, 0.355, 0.582, 0.492],
      thresholdLow: 18,
      thresholdHigh: 50
    },
    {
      id: 'watteau-cape',
      srcPath: findLatest('watteau_tulle_shoulder_cape_'),
      roi: [0.10, 0.20, 0.90, 0.95],
      thresholdLow: 11,
      thresholdHigh: 42,
      tulleBoost: true,
      excludeMannequinBody: true
    },
    {
      id: 'cathedral-veil',
      srcPath: findLatest('cathedral_veil_mannequin_'),
      roi: [0.03, 0.07, 0.97, 0.96],
      thresholdLow: 11,
      thresholdHigh: 40,
      tulleBoost: true,
      excludeMannequinBody: true
    },
    {
      id: 'pearl-veil',
      srcPath: findLatest('veil_pearl_tulle_mannequin_'),
      roi: [0.15, 0.08, 0.85, 0.84],
      thresholdLow: 20,
      thresholdHigh: 56,
      tulleBoost: false,
      excludeMannequinBody: true
    },
    {
      id: 'lace-sleeves',
      srcPath: findLatest('chantilly_lace_sleeves_mannequin_'),
      roi: [0.27, 0.23, 0.73, 0.56],
      thresholdLow: 16,
      thresholdHigh: 46,
      tulleBoost: false,
      excludeMannequinBody: false
    }
  ];

  for (const spec of extractedSpecs) {
    if (!spec.srcPath) continue;
    await extractDiffLayer(spec);
    console.log(`Extracted PNG layer: ${spec.id}.png`);
  }

  // 2. Render calibrated 896x1200 transparent RGBA PNG layers for remaining accessories
  // Exact mannequin landmarks in 896x1200:
  // cx=448, crownY=112, faceBotY=228, neckY=246, shoulderL=352, shoulderR=544, shoulderY=286,
  // waistL=384, waistR=512, waistY=468, hipL=360, hipR=536, elbowL=328, elbowR=568, elbowY=468,
  // wristL=318, wristR=578, wristY=616, hemY=1128.
  const pearlStops = [-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42].map((t) => ({
    x: 448 + t * 124,
    y: 468 + (1 - Math.abs(t) * 2) * 8
  }));

  const svgLayers = {
    'floral-vine-belt': `
      <g filter="url(#dropS)">
        <path d="M386 464 Q448 480 510 464" fill="none" stroke="#d9cfc3" stroke-width="4" stroke-linecap="round"/>
        ${pearlStops.map((p, i) => `
          <g transform="translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})">
            <ellipse cx="-6" cy="-3" rx="5" ry="2.2" transform="rotate(-24)" fill="#f3ede4" stroke="#c8bdb0" stroke-width="0.7"/>
            <ellipse cx="6" cy="3" rx="5" ry="2.2" transform="rotate(24)" fill="#f3ede4" stroke="#c8bdb0" stroke-width="0.7"/>
            <circle cx="0" cy="0" r="${i === 3 ? 5.5 : 4.2}" fill="url(#pearlG)" stroke="#c7b8a6" stroke-width="0.8"/>
          </g>
        `).join('')}
      </g>
    `,
    'blusher-veil': `
      <g>
        <path d="M398 128 Q448 108 498 128 Q514 198 448 218 Q382 198 398 128 Z"
              fill="url(#laceP)" fill-opacity="0.62" stroke="#ffffff" stroke-opacity="0.75" stroke-width="1.3"/>
        <circle cx="404" cy="130" r="4.5" fill="url(#pearlG)" stroke="#cbbba8" stroke-width="0.9"/>
        <circle cx="492" cy="130" r="4.5" fill="url(#pearlG)" stroke="#cbbba8" stroke-width="0.9"/>
      </g>
    `,
    'pearl-capelet': `
      <g filter="url(#dropS)">
        <path d="M414 252 Q448 270 482 252 Q560 282 576 384 Q448 418 320 384 Q336 282 414 252 Z"
              fill="url(#tulleG)" stroke="#ffffff" stroke-opacity="0.82" stroke-width="2"/>
        ${[-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45].map((t) => {
          const px = 448 + t * 246;
          const py = 386 + (1 - Math.abs(t) * 2) * 18;
          return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3.6" fill="url(#pearlG)" stroke="#cfc3b4" stroke-width="0.7"/>`;
        }).join('')}
      </g>
    `,
    'silk-scarf': `
      <g filter="url(#dropS)">
        <path d="M414 240 Q448 262 482 240 L480 262 Q448 282 416 262 Z" fill="url(#silkG)" stroke="#dcd1c4" stroke-width="1"/>
        <path d="M466 265 Q522 296 558 585 L528 608 Q500 325 452 272 Z" fill="url(#silkG)" fill-opacity="0.94" stroke="#dcd1c4" stroke-width="0.9"/>
      </g>
    `,
    'bishop-sleeves': `
      <g filter="url(#dropS)">
        <path d="M342 308 Q364 302 378 318 Q376 472 346 592 L310 592 Q292 465 322 328 Z"
              fill="url(#tulleG)" stroke="#ffffff" stroke-opacity="0.84" stroke-width="1.8"/>
        <path d="M554 308 Q532 302 518 318 Q520 472 550 592 L586 592 Q604 465 574 328 Z"
              fill="url(#tulleG)" stroke="#ffffff" stroke-opacity="0.84" stroke-width="1.8"/>
        <rect x="309" y="590" width="38" height="14" rx="4" fill="url(#silkG)" stroke="#d5cabd" stroke-width="1"/>
        <rect x="549" y="590" width="38" height="14" rx="4" fill="url(#silkG)" stroke="#d5cabd" stroke-width="1"/>
      </g>
    `,
    'opera-gloves': `
      <g>
        <path d="M326 392 L364 390 L342 622 L308 622 Z" fill="url(#tulleG)" stroke="#ffffff" stroke-opacity="0.82" stroke-width="1.5"/>
        <path d="M570 392 L532 390 L554 622 L588 622 Z" fill="url(#tulleG)" stroke="#ffffff" stroke-opacity="0.82" stroke-width="1.5"/>
      </g>
    `,
    'tulle-overskirt': `
      <g filter="url(#dropS)">
        <path d="M385 462 Q448 476 511 462 L512 476 Q448 490 384 476 Z" fill="url(#silkG)" stroke="#ddd2c5" stroke-width="1"/>
        <path d="M384 476 L414 480 Q368 780 315 1135 L145 1118 Q265 770 354 530 Z"
              fill="url(#tulleG)" stroke="#ffffff" stroke-opacity="0.72" stroke-width="1.5"/>
        <path d="M512 476 L482 480 Q528 780 581 1135 L751 1118 Q631 770 542 530 Z"
              fill="url(#tulleG)" stroke="#ffffff" stroke-opacity="0.72" stroke-width="1.5"/>
      </g>
    `,
    'soft-overskirt': `
      <g filter="url(#dropS)">
        <path d="M384 460 Q448 474 512 460 L514 478 Q448 492 382 478 Z" fill="url(#silkG)" stroke="#d9cebf" stroke-width="1"/>
        <path d="M384 478 L412 482 Q364 785 304 1132 L175 1118 Q272 770 356 528 Z"
              fill="url(#silkG)" fill-opacity="0.86" stroke="#ded3c6" stroke-width="1.4"/>
        <path d="M512 478 L484 482 Q532 785 592 1132 L721 1118 Q624 770 540 528 Z"
              fill="url(#silkG)" fill-opacity="0.86" stroke="#ded3c6" stroke-width="1.4"/>
      </g>
    `,
    'pearl-collar': `
      <g filter="url(#dropS)">
        ${Array.from({ length: 17 }, (_, i) => {
          const t = (i / 16) * 2 - 1;
          const x = 448 + t * 31;
          const y = 236 + (1 - t * t) * 12;
          const r = 3.0 + (1 - Math.abs(t)) * 1.3;
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="url(#pearlG)" stroke="#c7b8a6" stroke-width="0.6"/>`;
        }).join('')}
      </g>
    `,
    'crystal-drop-earrings': `
      <g filter="url(#dropS)">
        <circle cx="402" cy="186" r="3" fill="#d7be8f"/>
        <line x1="402" y1="189" x2="402" y2="202" stroke="#d7be8f" stroke-width="1.5"/>
        <polygon points="402,200 406,208 402,216 398,208" fill="#ffffff" stroke="#d7be8f" stroke-width="0.9"/>
        <circle cx="494" cy="186" r="3" fill="#d7be8f"/>
        <line x1="494" y1="189" x2="494" y2="202" stroke="#d7be8f" stroke-width="1.5"/>
        <polygon points="494,200 498,208 494,216 490,208" fill="#ffffff" stroke="#d7be8f" stroke-width="0.9"/>
      </g>
    `,
    'bridal-corset': `
      <g filter="url(#dropS)">
        <path d="M412 325 Q416 392 424 462" fill="none" stroke="#efe6d8" stroke-width="4" stroke-linecap="round"/>
        <path d="M484 325 Q480 392 472 462" fill="none" stroke="#efe6d8" stroke-width="4" stroke-linecap="round"/>
        <path d="M448 334 L448 464" fill="none" stroke="#f5eee3" stroke-width="3.2" stroke-linecap="round"/>
        ${[348, 382, 416, 448].map((y) => `<circle cx="448" cy="${y}" r="2.8" fill="url(#pearlG)"/>`).join('')}
      </g>
    `,
    'sash-s156': `
      <g filter="url(#dropS)">
        <path d="M385 462 Q448 474 511 462" fill="none" stroke="#efe8dc" stroke-width="1.5"/>
        ${Array.from({ length: 19 }, (_, i) => {
          const t = (i / 18) * 2 - 1;
          const x = 448 + t * 62;
          const y1 = 463 + (1 - t * t) * 7;
          const y2 = 472 + (1 - t * t) * 10;
          return `<circle cx="${x.toFixed(1)}" cy="${y1.toFixed(1)}" r="3.4" fill="url(#pearlG)" stroke="#cbbba8" stroke-width="0.6"/>
                  <circle cx="${x.toFixed(1)}" cy="${y2.toFixed(1)}" r="4.0" fill="url(#pearlG)" stroke="#cbbba8" stroke-width="0.6"/>`;
        }).join('')}
      </g>
    `,
    'sash-s154': `
      <g filter="url(#dropS)">
        <path d="M384 461 Q448 475 512 461 L512 474 Q448 488 384 474 Z" fill="url(#silkG)" stroke="#dcd1c4" stroke-width="0.9"/>
        ${Array.from({ length: 15 }, (_, i) => {
          const t = (i / 14) * 2 - 1;
          const x = 448 + t * 54;
          const y = 468 + (1 - t * t) * 6;
          return `<polygon points="${x},${y - 4.5} ${x + 3.5},${y} ${x},${y + 4.5} ${x - 3.5},${y}" fill="#ffffff" stroke="#cfc3b4" stroke-width="0.7"/>`;
        }).join('')}
      </g>
    `,
    'sash-s33': `
      <g filter="url(#dropS)">
        <path d="M384 459 Q448 474 512 459 L513 477 Q448 492 383 477 Z" fill="url(#silkG)" stroke="#d9cebf" stroke-width="1"/>
        ${Array.from({ length: 11 }, (_, i) => {
          const t = (i / 10) * 2 - 1;
          const x = 448 + t * 48;
          const y = 468 + (1 - t * t) * 7;
          const s = i === 5 ? 7 : 5;
          return `<polygon points="${x},${y - s} ${x + s * 0.9},${y} ${x},${y + s} ${x - s * 0.9},${y}" fill="#ffffff" stroke="#b9ab99" stroke-width="0.8"/>`;
        }).join('')}
      </g>
    `,
    'sash-s153': `
      <g filter="url(#dropS)">
        <path d="M385 463 Q448 475 511 463 L511 473 Q448 485 385 473 Z" fill="#e6d6be" fill-opacity="0.92" stroke="#cfc0a9" stroke-width="0.8"/>
        ${Array.from({ length: 13 }, (_, i) => {
          const t = (i / 12) * 2 - 1;
          const x = 448 + t * 50;
          const y = 468 + (1 - t * t) * 5;
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.8" fill="url(#pearlG)" stroke="#c7b59d" stroke-width="0.6"/>`;
        }).join('')}
      </g>
    `,
    'sash-s151': `
      <g filter="url(#dropS)">
        <path d="M385 462 Q448 475 511 462 L511 474 Q448 487 385 474 Z" fill="#eceae6" fill-opacity="0.94" stroke="#c8c4bd" stroke-width="0.9"/>
        ${Array.from({ length: 13 }, (_, i) => {
          const t = (i / 12) * 2 - 1;
          const x = 448 + t * 52;
          const y = 468 + (1 - t * t) * 6;
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="#e2dfda" stroke="#aba69e" stroke-width="0.7"/>`;
        }).join('')}
      </g>
    `,
    'acc-jacket-a1408j': `
      <g filter="url(#dropS)">
        <path d="M418 228 Q448 236 478 228 L496 276 Q448 286 400 276 Z" fill="url(#laceP)" stroke="#ffffff" stroke-opacity="0.85" stroke-width="1.5"/>
        <path d="M342 308 Q364 302 378 318 L346 592 L310 592 Z" fill="url(#laceP)" stroke="#ffffff" stroke-opacity="0.86" stroke-width="1.6"/>
        <path d="M554 308 Q532 302 518 318 L550 592 L586 592 Z" fill="url(#laceP)" stroke="#ffffff" stroke-opacity="0.86" stroke-width="1.6"/>
      </g>
    `,
    'acc-sleeves-pearl': `
      <g filter="url(#dropS)">
        <path d="M342 308 Q364 302 378 318 L346 592 L310 592 Z" fill="url(#tulleG)" stroke="#ffffff" stroke-opacity="0.8" stroke-width="1.5"/>
        <path d="M554 308 Q532 302 518 318 L550 592 L586 592 Z" fill="url(#tulleG)" stroke="#ffffff" stroke-opacity="0.8" stroke-width="1.5"/>
        ${[340, 390, 440, 490, 540].map((y, idx) => `
          <circle cx="${348 - idx * 5}" cy="${y}" r="3.2" fill="url(#pearlG)" stroke="#cbbba8" stroke-width="0.6"/>
          <circle cx="${548 + idx * 5}" cy="${y}" r="3.2" fill="url(#pearlG)" stroke="#cbbba8" stroke-width="0.6"/>
        `).join('')}
      </g>
    `,
    'acc-train-a1478t': `
      <g filter="url(#dropS)">
        <path d="M384 460 Q448 474 512 460 L514 478 Q448 492 382 478 Z" fill="url(#silkG)" stroke="#d9cebf" stroke-width="1"/>
        <path d="M384 478 L416 482 Q360 790 278 1138 L120 1122 Q242 780 350 528 Z" fill="url(#silkG)" fill-opacity="0.88" stroke="#ded3c6" stroke-width="1.5"/>
        <path d="M512 478 L480 482 Q536 790 618 1138 L776 1122 Q654 780 546 528 Z" fill="url(#silkG)" fill-opacity="0.88" stroke="#ded3c6" stroke-width="1.5"/>
      </g>
    `
  };

  for (const [id, inner] of Object.entries(svgLayers)) {
    await renderSvgLayer(id, inner);
    console.log(`Rendered calibrated PNG layer: ${id}.png`);
  }
};

run().catch((e) => { console.error(e); process.exit(1); });
