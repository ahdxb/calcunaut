// Small pixel icons (missions, player helmets) rendered to data URLs for use in the HTML UI.
import { Buf, lerpHex } from './render/pixel.js';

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
