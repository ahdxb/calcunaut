// The normal playfield sets the pixel pitch for the entire window, including full-screen cutscenes.
export function gamePixelSize(width, height, dpr) {
  const portrait = height >= width;
  const fieldWidth = portrait ? width : width / 2;
  const fieldHeight = portrait ? height * 0.4 : height;
  const target = Math.min(fieldWidth / 240, fieldHeight * 0.72 / 240, 3);
  return Math.max(1, Math.round(target * dpr)) / dpr;
}

// Reserve layout space for a native texture at the current presentation scale.
export function setArtSize(element, width, height) {
  element.style.setProperty('--art-width', width);
  element.style.setProperty('--art-height', height);
}

export function surfaceSize(bounds, pixelSize) {
  return {
    width: Math.max(1, Math.ceil(bounds.width / pixelSize)),
    height: Math.max(1, Math.ceil(bounds.height / pixelSize)),
  };
}

// Paint at native resolution, then scale the texture. Browsers can round an <img>'s CSS box
// before resampling it, producing uneven rows even when its requested device size is exact.
export function presentSprite(img) {
  let slot = img.parentElement;
  if (!slot.classList.contains('pixel-art')) {
    slot = document.createElement('span');
    slot.className = 'pixel-art';
    const surface = document.createElement('canvas');
    surface.setAttribute('aria-hidden', 'true');
    img.replaceWith(slot);
    slot.append(img, surface);
  }
  const surface = slot.lastElementChild;
  surface.width = img.naturalWidth;
  surface.height = img.naturalHeight;
  surface.getContext('2d').drawImage(img, 0, 0);
  setArtSize(slot, surface.width, surface.height);
}
