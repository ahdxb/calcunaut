const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
export async function until(check) {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await wait(50);
  }
  throw new Error('Timed out waiting for ' + check);
}

// Follow shipped artwork through offscreen composition as well as its final draw onto the scene.
// The CSS scale test alone cannot see an enlarged bitmap inside a correctly sized canvas.
export function watchBitmapDraws(win) {
  const prototype = win.CanvasRenderingContext2D.prototype;
  const drawImage = prototype.drawImage;
  const provenance = new WeakMap(), drawn = new Set();
  const assetRoot = new URL('../assets/', location.href).href;
  let failure;
  prototype.drawImage = function (image, ...args) {
    let source = provenance.get(image);
    if (image instanceof win.HTMLImageElement && image.currentSrc.startsWith(assetRoot)) {
      source = image.currentSrc.slice(assetRoot.length);
    }
    if (source) {
      const width = image.naturalWidth ?? image.width, height = image.naturalHeight ?? image.height;
      const [sx, sy, sw, sh] = args.length === 8 ? args : [0, 0, width, height];
      const [dx, dy, dw = sw, dh = sh] = args.length === 8 ? args.slice(4) : args;
      const m = this.getTransform();
      const x = m.transformPoint({ x: dx, y: dy });
      // A native draw may crop, mirror or turn by a quarter rotation.
      const basis = [m.a * dw / sw, m.b * dw / sw, m.c * dh / sh, m.d * dh / sh];
      const integral = v => Math.abs(v - Math.round(v)) < 1e-6;
      const [a, b, c, d] = basis.map(Math.round);
      if (![sx, sy, sw, sh, x.x, x.y, ...basis].every(integral)
          || Math.abs(a) + Math.abs(b) !== 1
          || Math.abs(c) + Math.abs(d) !== 1
          || Math.abs(a * d - b * c) !== 1) {
        failure ??= source + ' was resampled or drawn between scene pixels';
      }
      provenance.set(this.canvas, source);
      drawn.add(source);
    }
    return drawImage.call(this, image, ...args);
  };
  return () => {
    if (failure) throw new Error(failure);
    if (!drawn.size) throw new Error('No shipped artwork was observed during the ISS sequence');
  };
}

export async function checkArt(win, label, expectedPitch, physicalCanvas) {
  const doc = win.document;
  await Promise.all([...doc.images].filter(img => img.src).map(img => img.decode()));
  await new Promise(resolve => win.requestAnimationFrame(() => win.requestAnimationFrame(resolve)));
  const pitch = parseFloat(win.getComputedStyle(doc.documentElement).getPropertyValue('--game-pixel'));
  const physical = pitch * win.devicePixelRatio;
  const requestedDpr = new URLSearchParams(location.search).get('dpr');
  if (requestedDpr && Number(requestedDpr) !== win.devicePixelRatio) throw new Error('Unexpected device density');
  if (!Number.isFinite(pitch) || physical < 1 || Math.abs(physical - Math.round(physical)) > 1e-8 || (expectedPitch && pitch !== expectedPitch))
    throw new Error(label + ' changed the pixel pitch');
  for (const el of doc.querySelectorAll('#app img, #app canvas, #app svg')) {
    if (!el.getClientRects().length) continue;
    if (el instanceof win.HTMLImageElement) {
      const texture = el.nextElementSibling;
      if (texture?.width !== el.naturalWidth || texture?.height !== el.naturalHeight)
        throw new Error(label + ' is missing its native sprite texture');
    }
    if (el === physicalCanvas) {
      const box = el.getBoundingClientRect();
      if (win.getComputedStyle(el).transform !== 'none' || box.x !== 0 || box.y !== 0 ||
          Math.round(box.width * win.devicePixelRatio) !== el.width ||
          Math.round(box.height * win.devicePixelRatio) !== el.height)
        throw new Error(label + ' resampled the physical framebuffer');
      continue;
    }
    if (el instanceof win.HTMLCanvasElement) {
      const css = win.getComputedStyle(el);
      if (parseFloat(css.width) !== el.width || parseFloat(css.height) !== el.height)
        throw new Error(label + ' resampled a canvas during CSS layout');
    }
    const w = el.naturalWidth ?? el.viewBox?.baseVal.width ?? el.width;
    const h = el.naturalHeight ?? el.viewBox?.baseVal.height ?? el.height;
    const box = el.getBoundingClientRect();
    // Browsers quantize layout coordinates to a fraction of a CSS pixel.
    if (Math.abs(box.width - w * pitch) > .02 || Math.abs(box.height - h * pitch) > .02)
      throw new Error(label + ' scaled ' + (el.id || el.outerHTML.slice(0, 60)));
  }
  return pitch;
}
