// Small pixel icons (missions, player helmets) rendered to data URLs for use in the HTML UI.
import { Buf, lerpHex, scaledURL } from './render/pixel.js';

const ICONS = {
  dog: [[
    '.BB......BB.',
    '.BBB....BBB.',
    '.BBbbbbbbBB.',
    '..bbbbbbbb..',
    '.bbwkbbwkbb.',
    '.bbwwbbwwbb.',
    '.bbbbbbbbbb.',
    '..bbbkkbbb..',
    '..bbwkkwbb..',
    '...bwwwwb...',
    '....bppb....',
    '.....pp.....',
  ], { B: '#6a3a1a', b: '#c88a4a', w: '#ffffff', k: '#1a1a1a', p: '#ff7aa8' }],
  helmet: [[
    '...wwwwww...',
    '..wwwwwwww..',
    '.wwrrrrrrww.',
    '.wrvvvvvvrw.',
    'wwvvvvvvvvww',
    'wwvhvvvvvvww',
    'wwvvvvvvvvww',
    'wwrvvvvvvrww',
    '.wwrrrrrrww.',
    '.wwwwwwwwww.',
    '..gggggggg..',
    '..gggggggg..',
  ], { w: '#f4f4fa', r: '#e8454a', v: '#2a3a7a', h: '#8ab0ff', g: '#9a9ab0' }],
  moon: [[
    '.......f....',
    '.......fRRR.',
    '.......fRWR.',
    '...yyyyf....',
    '..yyyyyfyy..',
    '.yyccyyfyyy.',
    '.yyyyyyyycy.',
    'yyyyyccyyyyy',
    'yycyyyyyyyyy',
    '.yyyyyycyyy.',
    '..yyyyyyyy..',
    '...yyyyyy...',
  ], { f: '#c8c8d8', R: '#e8454a', W: '#ffffff', y: '#e8e4c8', c: '#a8a48a' }],
  mars: [[
    '..........r.',
    '.........rw.',
    '........rw..',
    '...ooooo.f..',
    '..oooooooo..',
    '.ooOooooooo.',
    '.oooooOoooo.',
    'ooooooooOooo',
    'ooOoooooooo.',
    '.ooooooOoo..',
    '..oooooooo..',
    '...oooooo...',
  ], { o: '#e8744a', O: '#a84a30', r: '#e8454a', w: '#ffffff', f: '#ffd040' }],
  tape: [[
    '............',
    'kkkkkkkkkkkk',
    'kOOOOOOOOOOk',
    'kOyyyyyyyyOk',
    'kOwkwOOwkwOk',
    'kOkkkOOkkkOk',
    'kOwkwOOwkwOk',
    'kOyyyyyyyyOk',
    'kOOOOOOOOOOk',
    'kOOkkkkkkOOk',
    'kkkkkkkkkkkk',
    '............',
  ], { O: '#ff8a3a', y: '#ffe066', w: '#ffffff', k: '#1a1a2a' }],
};

const cache = new Map();

function toURL(rows, colors, scale) {
  const b = new Buf(rows[0].length * scale, rows.length * scale);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (colors[ch]) b.rect(x * scale, y * scale, scale, scale, colors[ch]); }));
  return b.canvas.toDataURL();
}

export function iconURL(name, scale = 4) {
  const k = name + scale;
  if (!cache.has(k)) {
    const [rows, colors] = ICONS[name];
    cache.set(k, toURL(rows, colors, scale));
  }
  return cache.get(k);
}

/** Astronaut helmet in the player's colour. */
export function avatarURL(color, scale = 4) {
  const k = 'av' + color + scale;
  if (!cache.has(k)) {
    const rows = [
      '...cccccc...',
      '..cccccccc..',
      '.ccvvvvvvcc.',
      '.cvvhhvvvvc.',
      'ccvvhvvvvvcc',
      'ccvvvvvvvvcc',
      '.cvvvvvvvvc.',
      '.ccvvvvvvcc.',
      '..cccccccc..',
      '.dddddddddd.',
      'dddwddddwddd',
      'dddddddddddd',
    ];
    cache.set(k, toURL(rows, { c: color, d: lerpHex(color, '#000000', 0.35), v: '#1e2448', h: '#c8d8ff', w: '#ffffff' }, scale));
  }
  return cache.get(k);
}

export function guestURL(scale = 4) {
  return avatarURL('#b8b8c8', scale);
}

// ---------------------------------------------------------------- hangar badges

const RIMS = [
  ['#8a4a1a', '#c87a3a', '#f0a868'], // bronze
  ['#6a7488', '#b8c4d8', '#f0f4fa'], // silver
  ['#8a6010', '#e8b830', '#fff0a0'], // gold
];

/** A round mission patch: the mission's icon inside a bronze, silver or gold rim (tier 0..2). locked = dark outline. */
export function patchURL(icon, tier, locked = false, scale = 3) {
  const k = `patch${icon}${tier}${locked}${scale}`;
  if (!cache.has(k)) {
    const S = 18, c = 8.5;
    const b = new Buf(S, S);
    const [rows, colors] = ICONS[icon];
    const rim = locked ? ['#3a3456', '#4a4468', '#5a5478'] : RIMS[tier];
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = x + 0.5 - c, dy = y + 0.5 - c, d = Math.hypot(dx, dy);
        if (d > 8.6) continue;
        if (d > 6.9) {
          const light = (-dx - dy) / d; // lit from the top left
          b.set(x, y, light > 0.45 ? rim[2] : light < -0.45 ? rim[0] : rim[1]);
          continue;
        }
        b.set(x, y, locked ? '#1c1830' : '#1e2448');
        const ch = rows[y - 3]?.[x - 3];
        if (ch && colors[ch] && d < 6.9) b.set(x, y, locked ? '#3a3456' : colors[ch]);
      }
    if (!locked) { b.set(5, 2, '#ffffff'); b.set(4, 3, rim[2]); } // shine
    cache.set(k, scaledURL(b, scale));
  }
  return cache.get(k);
}

/** Rank insignia: gold stripes, one per rank above Cadet, and a star for the top rank. null for Cadet. */
export function rankURL(index, top, scale = 3) {
  if (!index) return null;
  const k = `rank${index}${top}${scale}`;
  if (!cache.has(k)) {
    const b = new Buf(12, 12);
    const o = '#3a2a10', g = '#ffd84a', h = '#fff4b0';
    if (index >= top) {
      b.map([
        '.....oo.....',
        '....ohho....',
        '....ohgo....',
        'oooooggooooo',
        'ohhhhgggggo.',
        '.oggggggggo.',
        '..ogggggo...',
        '..oggggggo..',
        '.ogggoogggo.',
        '.oggo..oggo.',
        'oggo....oggo',
        'ooo......ooo',
      ], { o, g, h });
    } else {
      for (let i = 0; i < index; i++) {
        const y = 9 - i * 3;
        b.rect(1, y - 1, 10, 4, o);
        b.rect(2, y, 8, 1, h);
        b.rect(2, y + 1, 8, 1, g);
      }
    }
    cache.set(k, scaledURL(b, scale));
  }
  return cache.get(k);
}
