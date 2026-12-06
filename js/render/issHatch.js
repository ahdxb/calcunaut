import { makeCanvas } from './pixel.js';

const SIZE = 384;
const MAYA_LEFT = 224;
const MAYA_FEET_Y = 289;
const MAYA_HEIGHT = 185;

function drawDeckStripe(g) {
  const vanishingX = 222, vanishingY = 192;
  const nearCenter = 52, nearHalfWidth = 8;
  // Both edges use the same vanishing point all the way across the hatch.
  g.save();
  for (let y = vanishingY; y < SIZE; y++) {
    const depth = (y - vanishingY) / (SIZE - vanishingY);
    const center = vanishingX + (nearCenter - vanishingX) * depth;
    const halfWidth = nearHalfWidth * depth;
    const left = Math.round(center - halfWidth), right = Math.round(center + halfWidth);
    const green = Math.round(145 - 18 * depth ** 4);
    g.globalAlpha = Math.min(1, (y - vanishingY) / 26);
    g.fillStyle = `rgb(254, ${green}, 4)`;
    g.fillRect(left, y, Math.max(1, right - left), 1);
  }
  g.restore();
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
    const width = Math.round(MAYA_HEIGHT * maya.naturalWidth / maya.naturalHeight);
    g.fillStyle = '#22233f';
    g.beginPath();
    g.ellipse(MAYA_LEFT + width * 0.43, MAYA_FEET_Y - 1, width * 0.52, 3, 0, 0, Math.PI * 2);
    g.fill();
    g.drawImage(maya, MAYA_LEFT, MAYA_FEET_Y - MAYA_HEIGHT, width, MAYA_HEIGHT);
  }
  return cv;
}
