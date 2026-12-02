// Small pixel icons (missions, player helmets) rendered to data URLs for use in the HTML UI.
// Mission icons are 12×12 or 16×16: the home screen draws them 48 px wide, so 4 or 3 screen pixels per pixel.
import { Buf, lerpHex, scaledURL } from './render/pixel.js';

const ICONS = {
  // Laika as in her photos: brown ears and eye patches, white blaze and muzzle, red collar with a tag.
  laika: [[
    '.O............O.',
    '.OO..........OO.',
    '.ObO........ObO.',
    '.ObpO......OpbO.',
    '.ObppO....OppbO.',
    '.ObppbOOOObppbO.',
    'ObbbbbbwwbbbbbbO',
    'ObbBBbbwwbbBBbbO',
    'ObBhkBbwwbBhkBbO',
    'ObBkkBwwwwBkkBbO',
    'ObbBBwwwwwwBBbbO',
    '.ObbwwwwwwwwbbO.',
    '.OwwwwkkkkwwwwO.',
    '..OswwwkkwwwsO..',
    '...ORrrrrrrRO...',
    '.......yY.......',
  ], { O: '#3a2010', b: '#a8683a', B: '#5a3018', p: '#ff9ab8', w: '#fff8ec', s: '#e0c8a8', k: '#1a1a1a', h: '#ffffff', r: '#e8454a', R: '#a82a30', y: '#ffd040', Y: '#c8922a' }],
  // Gagarin's own helmet: red CCCP lettering on the brow (a hint at this size), dark visor, orange suit.
  gagarin: [[
    '....oooooooo....',
    '..oowwwwwwwwoo..',
    '.owwwwwwwwwwwwo.',
    'owrrwrrwrrwrrwwo',
    'owrrwrrwrrwrwwwo',
    'owwwwwwwwwwwwwwo',
    'owwvvvvvvvvvvwwo',
    'owvhhvvvvvvvvvwo',
    'owvhvvvvvvvvvvwo',
    'owvvvvvvvvvvvvwo',
    'owvvvvvvvvvvvvwo',
    'owwwvvvvvvvvwwwo',
    '.owwwwwwwwwwwwo.',
    '..gggggggggggg..',
    '.OOOOOOOOOOOOOO.',
    'OOOOOOOOOOOOOOOO',
  ], { o: '#6a6a80', w: '#f4f4fa', r: '#e8454a', v: '#1e2a5a', h: '#8ab0ff', g: '#9a9ab0', O: '#f0802a' }],
  // Armstrong's Apollo helmet: gold sun visor with the grey Moon ground reflected low in it, white suit at the neck.
  // Same frame as Gagarin's helmet so the two read as a pair; the gold visor tells them apart.
  apollo: [[
    '....oooooooo....',
    '..oowwwwwwwwoo..',
    '.owwwwwwwwwwwwo.',
    'owwVVVVVVVVVVwwo',
    'owVvvvvvvvvvvVwo',
    'owVvhhvvvvvvvVwo',
    'owVvhvvvvvvvvVwo',
    'owVvvvvvvvvvvVwo',
    'owVvvvvvvvvvvVwo',
    'owVmmmvvvvvvvVwo',
    'owVMmmmmmmvvvVwo',
    'owwVVVVVVVVVVwwo',
    '.owwwwwwwwwwwwo.',
    '..gggggggggggg..',
    '.oSSSrSSSSbSSSo.',
    'oSSSSrSSSSbSSSSo',
  ], { o: '#6a6a80', w: '#f4f4fa', V: '#9a6a10', v: '#e0a828', h: '#fff0a0', m: '#b8b8c0', M: '#8a8a94', g: '#9a9ab0', S: '#e4e4ec', r: '#e8454a', b: '#3a6ae0' }],
  // Kirk's captain's tunic: gold shirt, black V collar, a silver inverted-V pin with a shadow, braid on the cuffs.
  tunic: [[
    '....oooooooo....',
    '..ooYYkkkkyyoo..',
    '.oYYyyykkyyyyyo.',
    'oYyAyyyyyyyyAyyo',
    'oyyAyyyyywyyAyyo',
    'oyyAyyyysssyAyyo',
    'oyyAyyyssyssAyyo',
    'oyyAyyysAyAsAyyo',
    'oyyAyyyAyyyAAyyo',
    'oyyAyyyyyyyyAyyo',
    'oyyAyyyyyyyyAyyo',
    'oBBAyyyyyyyyABBo',
    'okkAyyyyyyyyAkko',
    'oBBAyyyyyyyyABBo',
    'ooooyyyyyyyyoooo',
    '...oooooooooo...',
  ], { o: '#3a2a10', y: '#f0c030', Y: '#ffe48a', A: '#b8860e', k: '#1a1a1a', B: '#fff0a0', s: '#eef2fa', w: '#ffffff' }],
  // Quill's tape player: upright, blue with a silver strip, orange-foam headphones hooked over it.
  walkman: [[
    '...kkkkkkkkkk...',
    '..kmmmmmmmmmmk..',
    '.kmkkkkkkkkkkmk.',
    'kmkkkkkkkkkkkkmk',
    'kmkkbbbbbbbskkmk',
    'kkkkbkkkkkbskkkk',
    'kFFkbkgggkbskFFk',
    'kFfkbkgwgkbskfFk',
    'kFFkbkgggkbskFFk',
    '.kkkbkRRRkbskkk.',
    '...kbkgggkbsk...',
    '...kbkgwgkbsk...',
    '...kbkgggkbsk...',
    '...kbkkkkkbsk...',
    '...kbbbbbbbSk...',
    '...kkkkkkkkkk...',
  ], { k: '#1a1a2a', b: '#4a8ae0', s: '#dcdce8', S: '#8a8aa0', R: '#e8454a', w: '#ffffff', g: '#3a3a4a', m: '#c8c8d8', F: '#ff8a3a', f: '#c85a1a' }],
  // HAL's camera eye: a red lens with a hot yellow centre in a black panel, framed in silver so it shows on the night sky.
  // An original look-alike of the film computer.
  hal: [[
    '................',
    '..ssssssssssss..',
    '.sSSSSSSSSSSSSs.',
    '.sSkkkkkkkkkkSs.',
    '.sSkkkrrrrkkkSs.',
    '.sSkkrRRRRrkkSs.',
    '.sSkrRRyyRRrkSs.',
    '.sSkrRyYYyRrkSs.',
    '.sSkrRyYYyRrkSs.',
    '.sSkrRRyyRRrkSs.',
    '.sSkkrRRRRrkkSs.',
    '.sSkkkrrrrkkkSs.',
    '.sSkkkkkkkkkkSs.',
    '.sSkkkkkkkkkkSs.',
    '.sSSSSSSSSSSSSs.',
    '..ssssssssssss..',
  ], { s: '#5a5a6a', S: '#c8c8d8', k: '#0e0e14', r: '#6a0a0a', R: '#e8202a', y: '#ff8a3a', Y: '#ffe080' }],
};

const cache = new Map();

function toURL(rows, colors, scale) {
  const b = new Buf(rows[0].length * scale, rows.length * scale);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (colors[ch]) b.rect(x * scale, y * scale, scale, scale, colors[ch]); }));
  return b.canvas.toDataURL();
}

/** Mission icon for an <img> shown `px` CSS pixels wide, drawn at the nearest whole scale. */
export function iconURL(name, px = 48) {
  const [rows, colors] = ICONS[name];
  const scale = Math.max(1, Math.round(px / rows.length));
  const k = name + scale;
  if (!cache.has(k)) cache.set(k, toURL(rows, colors, scale));
  return cache.get(k);
}

// ---------------------------------------------------------------- player helmets

/** Parts a player can pick in the astronaut editor, first option = default. */
export const LOOK_PARTS = {
  helmet: ['classic', 'dark', 'knight'],
  face: ['none', 'frog', 'penguin'],
  ears: ['none', 'cat', 'bunny'],
  shell: ['plain', 'two'],
};

/** A complete look from whatever was saved: missing or unknown parts fall back to the default. */
export function normLook(look) {
  const out = {};
  for (const [part, opts] of Object.entries(LOOK_PARTS)) out[part] = opts.includes(look?.[part]) ? look[part] : opts[0];
  if (out.helmet !== 'classic') out.face = 'none'; // the knights have no open visor
  return out;
}

// Helmets are 12×14: two spare rows on top for ears and plumes.
const CLASSIC = [
  '............',
  '............',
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
const DARK = [
  '............',
  '............',
  '...kkkkkk...',
  '..kkkkkkkk..',
  '.kkGGkkkkkk.',
  '.kGkkkkkkkk.',
  '.kkkkkkkkkk.',
  '.krrrrrrrrk.', // visor band in the player's colour
  '.krrrrrrrrk.',
  '.kkkkkkkkkk.',
  'kkkkmkkmkkkk',
  'kkkkmkkmkkkk',
  'kkkkkkkkkkkk',
  'kkk......kkk',
];
// Faces fill the classic visor (rows 4–9, columns 2–9) and stay inside it.
const FACES = {
  frog: [['wwggggww', 'wkggggkw', 'gggggggg', 'gFFFFFFg', 'gggggggg', '.gggggg.'], { g: '#6ad86a', F: '#2a7a3a', k: '#1a1a2a', w: '#ffffff' }],
  penguin: [['kkkkkkkk', 'kwwkkwwk', 'kwkwwkwk', 'kwwaawwk', '.wwwwww.', '..wwww..'], { k: '#2a2a3a', w: '#ffffff', a: '#ffb03a' }],
};
const EARS = {
  cat: [[['S.', 'Se', 'SS'], 0, 2], [['.S', 'eS', 'SS'], 0, 8]],
  bunny: [[['SS..SS', 'Se..eS', 'Se..eS'], 0, 3]],
};

function stamp(g, art, r0, c0) {
  art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') g[r0 + r][c0 + c] = ch; }));
}
function stripe(g, from, to, cell) {
  for (let r = from; r <= to; r++) for (const c of [5, 6]) if (g[r][c] === cell) g[r][c] = 't';
}

/** Astronaut helmet in the player's colour and look ({ helmet, face, ears, shell }). */
export function avatarURL(color, scale = 4, look = null) {
  const k = 'av' + color + scale + Object.values(normLook(look)).join();
  if (!cache.has(k)) cache.set(k, toURL(...avatarArt(color, look), scale));
  return cache.get(k);
}

/** The same helmet as a 14×14 array of colours (null = see-through), row by row: for drawing it into the scene. */
export function avatarPixels(color, look = null) {
  const [rows, colors] = avatarArt(color, look);
  return rows.flatMap((row) => [...row].map((ch) => colors[ch] || null));
}

function avatarArt(color, look) {
  const L = normLook(look);
  let g, colors;
  if (L.helmet === 'dark') {
    g = DARK.map((r) => [...r]);
    colors = { k: '#22222e', G: '#5a5a70', m: '#8a8aa0', r: color, S: '#22222e', t: '#5a5a70' };
    if (L.shell === 'two') stripe(g, 2, 6, 'k');
  } else if (L.helmet === 'knight') {
    g = CLASSIC.map((r) => [...r].map((ch) => (ch === 'v' || ch === 'h' ? 'c' : ch)));
    colors = { c: '#b8c4d8', d: '#7a8498', w: '#f4f4fa', k: '#1a1a2a', P: color, S: '#b8c4d8', t: color };
    if (L.shell === 'two') stripe(g, 2, 10, 'c');
    stamp(g, ['kkkkkk'], 5, 3); // T-shaped visor slit
    stamp(g, ['kk', 'kk', 'kk'], 6, 5);
  } else {
    g = CLASSIC.map((r) => [...r]);
    colors = { c: color, d: lerpHex(color, '#000000', 0.35), v: '#1e2448', h: '#c8d8ff', w: '#ffffff', S: color, t: '#f4f4fa' };
    if (L.shell === 'two') stripe(g, 2, 10, 'c');
    if (FACES[L.face]) {
      const [face, faceColors] = FACES[L.face];
      face.forEach((row, r) => [...row].forEach((ch, c) => {
        const cell = g[r + 4][c + 2];
        if (ch !== '.' && (cell === 'v' || cell === 'h')) g[r + 4][c + 2] = ch;
      }));
      g = g.map((row) => row.map((ch) => (ch === 'h' ? 'v' : ch)));
      Object.assign(colors, faceColors);
    }
  }
  colors.e = '#ff9ac8'; // inside of the ears
  for (const [art, r, c] of EARS[L.ears] || []) stamp(g, art, r, c);
  if (L.helmet === 'knight') stamp(g, ['PP', 'PP'], 0, 5); // plume
  const rows = g.map((row) => '.' + row.join('') + '.'); // pad to 14×14 so the image stays square
  return [rows, colors];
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
    const [rows, colors] = ICONS[icon];
    const n = rows.length, S = n + 6, c = S / 2 - 0.5, rIn = n / 2 + 0.9, rOut = n / 2 + 2.6; // 18×18 around a 12×12 icon
    const b = new Buf(S, S);
    const rim = locked ? ['#3a3456', '#4a4468', '#5a5478'] : RIMS[tier];
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = x + 0.5 - c, dy = y + 0.5 - c, d = Math.hypot(dx, dy);
        if (d > rOut) continue;
        if (d > rIn) {
          const light = (-dx - dy) / d; // lit from the top left
          b.set(x, y, light > 0.45 ? rim[2] : light < -0.45 ? rim[0] : rim[1]);
          continue;
        }
        b.set(x, y, locked ? '#1c1830' : '#1e2448');
        const ch = rows[y - 3]?.[x - 3];
        if (ch && colors[ch] && d < rIn) b.set(x, y, locked ? '#3a3456' : colors[ch]);
      }
    if (!locked) { b.set(5, 2, '#ffffff'); b.set(4, 3, rim[2]); } // shine
    cache.set(k, scaledURL(b, scale));
  }
  return cache.get(k);
}

// Rank insignia are 12×15: one to three gold chevrons, then a silver star, and a gold star for the top rank.
const RANK_STAR = [
  '.....s....',
  '....shs...',
  '....sss...',
  '.sssssssss',
  '..sssssss.',
  '...sssss..',
  '..sssssss.',
  '..sss.sss.',
  '.ss.....ss',
];
const CHEVRON = [[5, 0], [6, 0], [4, 1], [7, 1], [3, 2], [8, 2], [2, 3], [9, 3]]; // top edge of one chevron, two pixels thick
const MAX_CHEVRONS = 3;

/** Insignia for rank `index` (null for Cadet); `top` is the highest rank's index. */
export function rankURL(index, top, scale = 3) {
  if (!index) return null;
  const k = `rank${index}${top}${scale}`;
  if (!cache.has(k)) {
    const W = 12, H = 15;
    const g = Array.from({ length: H }, () => Array(W).fill('.'));
    let colors;
    if (index > MAX_CHEVRONS) {
      RANK_STAR.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') g[y + 3][x] = ch; }));
      colors = index >= top ? { s: '#ffd84a', h: '#fff4b0' } : { s: '#d8e0f0', h: '#ffffff' };
    } else {
      const y0 = H - 1 - (4 * (index - 1) + 5); // stacked from the bottom, a two-pixel gap between chevrons
      for (let i = 0; i < index; i++) {
        for (const [x, dy] of CHEVRON) {
          g[y0 + 4 * i + dy][x] = 'h';
          g[y0 + 4 * i + dy + 1][x] = 'g';
        }
      }
      colors = { h: '#fff4b0', g: '#ffd84a' };
    }
    // A dark outline keeps them readable on light and dark backgrounds.
    const filled = (x, y) => g[y]?.[x] !== undefined && g[y][x] !== '.' && g[y][x] !== 'o';
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (g[y][x] === '.' && (filled(x + 1, y) || filled(x - 1, y) || filled(x, y + 1) || filled(x, y - 1))) g[y][x] = 'o';
      }
    }
    const b = new Buf(W, H);
    b.map(g.map((row) => row.join('')), { ...colors, o: '#3a2a10' });
    cache.set(k, scaledURL(b, scale));
  }
  return cache.get(k);
}

// ---------------------------------------------------------------- home footer buttons

// 12×12 one-colour glyphs, drawn as inline SVG in currentColor so a palette change recolours them.
// '#' = the glyph, 'x' = the "off" mark, drawn at full strength while the rest is dimmed.
const GLYPHS = {
  progress: ['........###.', '........###.', '........###.', '........###.', '....###.###.', '....###.###.', '....###.###.', '....###.###.', '###.###.###.', '###.###.###.', '###.###.###.', '############'],
  auto: ['...#........', '.#...#......', '..###.......', '#.###.#.....', '..###.......', '.#...#......', '...#....###.', '.......##...', '......##....', '......##....', '.......##...', '........###.'],
  day: ['.....##.....', '.....##.....', '.#........#.', '..#.####.#..', '...######...', '##.######.##', '##.######.##', '...######...', '..#.####.#..', '.#........#.', '.....##.....', '.....##.....'],
  dusk: ['............', '.....##.....', '.#...##...#.', '..#......#..', '....####....', '...######...', '..########..', '############', '............', '..########..', '............', '....####....'],
  night: ['....####....', '..#####.....', '.####.......', '.###........', '####.....#..', '###.....###.', '###......#..', '####........', '.###........', '.####.......', '..#####.....', '....####....'],
  music: ['............', '....#######.', '....#######.', '....#.....#.', '....#.....#.', '....#.....#.', '....#.....#.', '..###...###.', '.####..####.', '.####..####.', '..##....##..', '............'],
  sound: ['............', '.....#......', '....##...#..', '...###....#.', '######..#..#', '######...#.#', '######...#.#', '######..#..#', '...###....#.', '....##...#..', '.....#......', '............'],
  soundOff: ['............', '.....#......', '....##......', '...###......', '######.x...x', '######..x.x.', '######...x..', '######..x.x.', '...###.x...x', '....##......', '.....#......', '............'],
};

function glyphRects(rows, ch) {
  let r = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      if (row[x] !== ch) { x++; continue; }
      let w = 1;
      while (row[x + w] === ch) w++;
      r += `<rect x="${x}" y="${y}" width="${w}" height="1"/>`;
      x += w;
    }
  });
  return r;
}

/** A footer button glyph as SVG markup: 'progress', a sky ('auto', 'day', 'dusk', 'night'), 'music' or 'sound'. off = dimmed and crossed out. */
export function glyphSVG(name, off = false, scale = 3) {
  const s = 12 * scale;
  let body;
  if (name === 'music' && off) {
    // The note dimmed, then a thick slash with a gap cut around it in the button's face colour.
    let cut = '', slash = '';
    for (let i = 0; i < 12; i++) {
      cut += `<rect x="${i - 1}" y="${i}" width="4" height="1"/>`;
      slash += `<rect x="${i}" y="${i}" width="2" height="1"/>`;
    }
    body = `<g opacity=".45">${glyphRects(GLYPHS.music, '#')}</g><g fill="var(--btn-sh)">${cut}</g>${slash}`;
  } else {
    const rows = GLYPHS[name === 'sound' && off ? 'soundOff' : name];
    body = `<g opacity="${off ? 0.45 : 1}">${glyphRects(rows, '#')}</g>${glyphRects(rows, 'x')}`;
  }
  return `<svg viewBox="0 0 12 12" width="${s}" height="${s}" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}
