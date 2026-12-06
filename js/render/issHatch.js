import { makeCanvas } from './pixel.js';

const SIZE = 384;
// The ISS art is drawn on a grid of 2×2 game pixels (see tools/iss-art.mjs): what is drawn here keeps to it.
const GRID = 2;
// The sprite is made at its size in the scene: 72×186, so it is drawn as is.
const MAYA_LEFT = 224;
const MAYA_FEET_Y = 290;
// The stripe colours the corridor art's own stripe was given, near and far.
const STRIPE = '#f9700f', STRIPE_FAR = '#d96b35';
const SHADOW = '#22233f';

const snap = (v) => Math.round(v / GRID) * GRID;

/** The deck stripe along the left wall, mirroring the one the corridor art has along the right. */
function drawDeckStripe(g) {
  const vanishingX = 222, vanishingY = 192;
  const nearCenter = 52, nearHalfWidth = 6;
  // Both edges use the same vanishing point all the way across the hatch.
  for (let y = vanishingY + 8; y < SIZE; y += GRID) {
    const depth = (y + GRID / 2 - vanishingY) / (SIZE - vanishingY);
    const center = vanishingX + (nearCenter - vanishingX) * depth;
    const halfWidth = nearHalfWidth * depth;
    const left = snap(center - halfWidth), width = Math.max(GRID, snap(center + halfWidth) - left);
    g.fillStyle = width > GRID ? STRIPE : STRIPE_FAR;
    g.fillRect(left, y, width, GRID);
  }
}

/** A flat shadow under her feet, two art pixels deep, its rows rounded at the ends. */
function drawShadow(g, cx, y, halfWidth) {
  g.fillStyle = SHADOW;
  g.fillRect(snap(cx - halfWidth + GRID * 2), y - GRID, snap(halfWidth * 2 - GRID * 4), GRID);
  g.fillRect(snap(cx - halfWidth), y, snap(halfWidth * 2), GRID);
}

/** Composite the illustrated deck, foreground arch and greeting sprite in that order. */
export function composeHatch(corridor, hatch, maya) {
  const cv = makeCanvas(SIZE, SIZE), g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#151c38';
  g.fillRect(0, 0, SIZE, SIZE);
  if (corridor.naturalWidth) {
    g.drawImage(corridor, 0, 0, SIZE, SIZE);
    drawDeckStripe(g);
  }
  if (hatch.naturalWidth) g.drawImage(hatch, 0, 0, SIZE, SIZE);
  if (maya.naturalWidth) {
    const w = maya.naturalWidth, h = maya.naturalHeight;
    drawShadow(g, MAYA_LEFT + w * 0.43, MAYA_FEET_Y - GRID, w * 0.52);
    g.drawImage(maya, MAYA_LEFT, MAYA_FEET_Y - h);
  }
  return cv;
}
