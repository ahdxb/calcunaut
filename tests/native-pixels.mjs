// An exact integer enlargement has colour changes only at multiples of its block size.
// Include the image edges and ignore fully transparent RGB. Solid fills have no measurable pitch.
export function repeatedBlockSize(rgba, width, height) {
  function gcd(a, b) {
    while (b) [a, b] = [b, a % b];
    return a;
  }
  const pixels = new Uint32Array(rgba.buffer, rgba.byteOffset, width * height);
  let block = gcd(width, height), horizontal = false, vertical = false;
  const color = i => rgba[i * 4 + 3] ? pixels[i] : 0;
  for (let y = 0; y < height && block > 1; y++) {
    for (let x = 0; x < width && block > 1; x++) {
      const i = y * width + x, value = color(i);
      if (x && color(i - 1) !== value) {
        horizontal = true;
        block = gcd(block, x);
      }
      if (y && color(i - width) !== value) {
        vertical = true;
        block = gcd(block, y);
      }
    }
  }
  return horizontal && vertical ? block : 1;
}
