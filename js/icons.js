// Small pixel icons (missions, player helmets) rendered to data URLs for use in the HTML UI.
// Mission icons and player helmets are 16×16: the home screen draws them 48 px wide, so 3 screen pixels per pixel.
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
  // (shaded: the shell goes from white to blue-grey, the visor is lighter at the top)
  gagarin: [[
    '....aaaaaaab....',
    '..acdddddddeab..',
    '.adfddddddeedeb.',
    'adggdggdggdggeeb',
    'adggfggdggdgeehi',
    'adddfffddddeeehi',
    'addjjjjjjjjjjehi',
    'adjkkjjjjjjjjjhi',
    'adjkjjjjjjjjjjhi',
    'adllllllllllllhi',
    'adllllllllllllhi',
    'beeemmmmmmmmehhi',
    '.beeeeeeeeeehhi.',
    '..nnnnnnnnooop..',
    '.qrqqqqqrrrrrrr.',
    'rrrrrrrrrrssssss',
  ], {
    a: '#9b9bab', b: '#9a9aab', c: '#9c9cab', d: '#f7f7fb', e: '#f4f4fa', f: '#fafafd',
    g: '#e8454a', h: '#d2d5e6', i: '#8f90a4', j: '#2b3b74', k: '#8ab0ff', l: '#1e2a5a',
    m: '#17214b', n: '#9a9ab0', o: '#9090a8', p: '#87879f', q: '#f0802a', r: '#e37525',
    s: '#d66a20' }],
  // Armstrong's Apollo helmet: gold sun visor with the grey Moon ground reflected low in it, white suit at the neck.
  // Same frame as Gagarin's helmet so the two read as a pair; the gold visor tells them apart.
  // (shaded: the gold visor runs from pale yellow to deep amber, the suit from white to blue-grey)
  apollo: [[
    '....aaaaaaab....',
    '..aacccccccdbb..',
    '.acccccddddddde.',
    'acdfggghhhhijdkl',
    'acfmmmmnnnnopqkl',
    'acgmrrnnnnoopskl',
    'acgmrnnnnooopskl',
    'bdhnnnnnnooopskl',
    'bdhnnnnnoooopskl',
    'bdtuuuoooooopskl',
    'bdvwxxxxxxpppqkl',
    'bddvyyyyyyzzjdkl',
    '.bdddddddddddkl.',
    '..AAAAAAAABBBC..',
    '.DEEEFEEGGHGGIJ.',
    'KGGGGFGGGGHIIIIJ',
  ], {
    a: '#9494a5', b: '#9393a5', c: '#f7f7fb', d: '#f4f4fa', e: '#8e8fa2', f: '#b59149',
    g: '#b59043', h: '#b48c3d', i: '#b28837', j: '#b08940', k: '#d2d5e6', l: '#898a9e',
    m: '#f4d876', n: '#eac04f', o: '#e0a828', p: '#c48f1e', q: '#ad863e', r: '#fff0a0',
    s: '#a98032', t: '#ad8b4e', u: '#bebec6', v: '#aa894c', w: '#8a8a94', x: '#b8b8c0',
    y: '#ac8a4e', z: '#ae8435', A: '#9a9ab0', B: '#9090a8', C: '#87879f', D: '#8c8c9f',
    E: '#e4e4ec', F: '#e8454a', G: '#d3d3e0', H: '#3a6ae0', I: '#c3c3d5', J: '#858599',
    K: '#8a8a9d' }],
  // Kirk's captain's tunic: gold shirt, black V collar, a silver inverted-V pin with a shadow, braid on the cuffs.
  // (shaded: the sleeves are lit from the left like cylinders, with warm folds in the gold)
  tunic: [[
    '....aabbbbcd....',
    '..aeffgggghicd..',
    '.jfkhhhggiiilim.',
    'nohphhhiiiiiqirs',
    'tlhphhiiiuiiqirs',
    'tlhphiiivvviqirs',
    'tlhpiiivvivvqirs',
    'tlhpiiivpipvqirs',
    'tlhpiiipiiipqirs',
    'tlhpiiiiiiiiqirs',
    'tlhpiiiiiiiwqirs',
    'xyzpiiiiiiwwqABC',
    'bggpiiiiiwwwqggb',
    'xyADiiiiwwwwpEBC',
    'FxGHiwwwwwwwIJCF',
    '...FdmmmmmmmF...',
  ], {
    a: '#937f4b', b: '#2c2315', c: '#8e732b', d: '#8c6e1e', e: '#937e49', f: '#ffe793',
    g: '#1a1a1a', h: '#f4cc4c', i: '#f0c030', j: '#937f4d', k: '#ffe48a', l: '#f8d868',
    m: '#84651a', n: '#93804f', o: '#ffe99c', p: '#b8860e', q: '#be8c13', r: '#cc981d',
    s: '#7c5c16', t: '#8f7838', u: '#ffffff', v: '#eef2fa', w: '#deac27', x: '#938459',
    y: '#fff3b3', z: '#fff2aa', A: '#fff0a0', B: '#f6e393', C: '#8e7d4b', D: '#af7e0d',
    E: '#faea9a', F: '#3a2a10', G: '#938351', H: '#7d5f17', I: '#7b5c15', J: '#91804e' }],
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
  // HAL's camera eye: a glowing red lens in a round black housing, ringed in lit silver so it shows on the night sky.
  // Shaded with in-between tones (generated by supersampling) so the circle looks smooth. An original look-alike of the film computer.
  hal: [[
    '.....aabbaa.....',
    '...acdeffegca...',
    '..ahfdaiiageha..',
    '.ahjklmnnmlkoha.',
    '.cfkmpqrrqpmkob.',
    'addlprsttsrplhua',
    'aeamqsvwwvsqmkxa',
    'bfinrtwyywtrnixb',
    'bfinrtwyywtrnixb',
    'aeamqsvwwvsqmkga',
    'agglprsttsrplzha',
    '.cekmpqrrqpmAxb.',
    '.ahoklmnnmlAdca.',
    '..ahohkiikzxca..',
    '...abuxxxghba...',
    '.....aabbaa.....',
  ], {
    a: '#303048', b: '#484848', c: '#484860', d: '#909090', e: '#c0c0c0', f: '#d8d8d8',
    g: '#787890', h: '#606078', i: '#181818', j: '#d8d8f0', k: '#303030', l: '#180018',
    m: '#300018', n: '#480018', o: '#a8a8c0', p: '#781818', q: '#a81818', r: '#c01818',
    s: '#f04830', t: '#f06030', u: '#787878', v: '#f09030', w: '#ffa848', x: '#9090a8',
    y: '#ffd890', z: '#606060', A: '#181830' }],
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

// ---------------------------------------------------------------- soundtrack icons

const SOUND_ICONS = {
  // Chiptune: a gamepad with a plus-shaped d-pad and two buttons.
  chip: [[
    '.kkkkkkkkkkkkkk.',
    'kGGGGGGGGGGGGGGk',
    'kGGGGkkGGGGGGGGk',
    'kGGGGkkGGGGRRGGk',
    'kGGkkkkkkGGRRGGk',
    'kGGkkkkkkGGGGBBk',
    'kGGGGkkGGGGGGBBk',
    'kGGGGkkGGGGGGGGk',
    'kGGGGGGGGGGGGGGk',
    'kGGkkGGGGGGkkGGk',
    '.kkkkkkkkkkkkkk.',
  ], { k: '#1a1a2a', G: '#b8b8d0', R: '#e8454a', B: '#4a8ae0' }],
  // Lo-Fi: a cassette tape with its two reels.
  lofi: [[
    'kkkkkkkkkkkkkkkk',
    'kooooooooooooook',
    'kowwwwwwwwwwwwok',
    'kowrrrrrrrrrrwok',
    'kowwwwwwwwwwwwok',
    'kokkkkkkkkkkkkok',
    'kokwwkkkkkkwwkok',
    'kokwwkkkkkkwwkok',
    'kokkkkkkkkkkkkok',
    'kooookkkkkkoooak',
    '.kkkkkkkkkkkkkk.',
  ], { k: '#2a1a14', o: '#e0a060', w: '#f4ecd8', r: '#e8454a', a: '#c88040' }],
  // Synthwave: a striped sunset over a neon grid.
  synth: [[
    '.....yyyyyy.....',
    '...yyyyyyyyyy...',
    '..yyyyyyyyyyyy..',
    '.yyyyyyyyyyyyyy.',
    '.oooooooooooooo.',
    '.oooooooooooooo.',
    '................',
    '..pppppppppppp..',
    '................',
    '...pppppppppp...',
    'cccccccccccccccc',
    '.....c.cc.c.....',
    'cccccccccccccccc',
    '..c..c.cc.c..c..',
    'cccccccccccccccc',
  ], { y: '#ffe04a', o: '#ff9a3a', p: '#ff5aa8', c: '#4ae0f0' }],
  // Rock: a lightning bolt.
  rock: [[
    '.......kkkkkk...',
    '......kyyyyyk...',
    '.....kyyyyyk....',
    '....kyyyyyyk....',
    '...kyyyyyyk.....',
    '..kyyyyyyyyyyk..',
    '..kyyyyyyyyyk...',
    '..kkkkkyyyyk....',
    '......kyyyyk....',
    '.....kyyyyk.....',
    '.....kyyyk......',
    '....kyyyk.......',
    '....kyyk........',
    '....kyk.........',
    '....kk..........',
  ], { k: '#5a2a0a', y: '#ffd84a' }],
  // Orchestra: a violin.
  orch: [[
    '.......kk.......',
    '.......kk.......',
    '.......dd.......',
    '.......dd.......',
    '.......dd.......',
    '....kkkkddkkk...',
    '...kbbbbbbbbbk..',
    '...kbbbbbbbbbk..',
    '....kbbbbbbbk...',
    '....kbbbbbbbk...',
    '...kbbbbbbbbbk..',
    '..kbbbbbbbbbbbk.',
    '..kbbfbbbbbfbbk.',
    '..kbbfbwwwbfbbk.',
    '...kbbbbwbbbbk..',
    '....kkkkkkkkk...',
  ], { k: '#3a1a08', d: '#4a2a14', b: '#e08a30', f: '#3a1a08', w: '#f4ecd8' }],
};

/** A hangar button picture for a soundtrack ('chip', 'lofi', 'synth', 'rock', 'orch'): 16×20 pixels at `scale`. */
export function soundIconURL(id, scale = 3) {
  const k = `sound${id}${scale}`;
  if (!cache.has(k)) {
    const [art, colors] = SOUND_ICONS[id] || SOUND_ICONS.chip;
    const pad = Math.floor((20 - art.length) / 2);
    const rows = [...Array(pad).fill('.'.repeat(16)), ...art, ...Array(20 - pad - art.length).fill('.'.repeat(16))];
    cache.set(k, toURL(rows, colors, scale));
  }
  return cache.get(k);
}

// ---------------------------------------------------------------- player helmets

/** Parts a player can pick in the astronaut editor, first option = default. */
export const LOOK_PARTS = {
  helmet: ['classic', 'dark', 'knight', 'diver'],
  face: ['none', 'frog', 'penguin', 'panda', 'pig', 'chick', 'bear'],
  ears: ['none', 'cat', 'bunny'],
  shell: ['plain', 'stripe', 'twin'], // shown as STRIPES: none, one stripe down the middle, two stripes
};

/** A complete look from whatever was saved: missing or unknown parts fall back to the default. */
export function normLook(look) {
  const out = {};
  for (const [part, opts] of Object.entries(LOOK_PARTS)) out[part] = opts.includes(look?.[part]) ? look[part] : opts[0];
  if (look?.shell === 'two') out.shell = 'stripe'; // saved before the name changed
  if (out.helmet === 'dark' || out.helmet === 'knight') out.face = 'none'; // the knights have no open visor
  return out;
}

// Helmets are 16×16, like the mission icons: three spare rows on top for ears.
// o outline · C c a shell light, mid, shade · f visor frame · v V visor upper, lower · h glint · d D collar · w collar lights.
const CLASSIC = [
  '................',
  '................',
  '....oooooooo....',
  '..ooCCCCcccaoo..',
  '.oCCCcccccccaao.',
  'oCCcffffffffcaao',
  'oCcfvvvvvvvvfcao',
  'oCcfvhhvvvvvfcao',
  'oCcfvhvvvvvvfcao',
  'oCcfvvvvvvvvfcao',
  'oCcfVVVVVVVVfcao',
  'oCcfVVVVVVVVfcao',
  '.oCcffffffffcao.',
  '..oaaccccccaao..',
  'oddwddddddddwddo',
  'oDDDDDDDDDDDDDDo',
];
const DARK = [
  '................',
  '................',
  '....oooooooo....',
  '..ooGGkkkkkkoo..',
  '.oGGkkkkkkkkkko.',
  'oGkkkkkkkkkkkkko',
  'oGkkkkkkkkkkkkko',
  'oGkRRRRRRRRRRkko', // visor band in the player's colour, lit on top and shaded below
  'oGkrrrrrrrrrrkko',
  'oGkqqqqqqqqqqkko',
  'okmkkkkkkkkkkmko', // breathing gear: cheek canisters, a mouth piece and a slatted grille
  'okmkkkmmmmkkkmko',
  '.okkkGkGGkGkkko.',
  '..okkGkGGkGkko..',
  'okkkkkkkkkkkkkko',
  'oooooooooooooooo',
];
// The brass diving helmet: a round brass dome, a big round window ringed in the player's colour, a collar in it too.
// (Rows 0–1 hold the little valve on top, drawn only when there are no ears.)
const DIVER = [
  '................',
  '................',
  '....oooooooo....',
  '..ooCCCCcccaoo..',
  '.oCCCcccccccaao.',
  'oCCcfbffffbfcaao',
  'oCCfvvvvvvvvfaao',
  'oCCfvhhvvvvvfaao',
  'oCCfvhvvvvvvfaao',
  'oCCfvvvvvvvvfaao',
  'oCCfvvvvVVVVfaao',
  'oCCfvvVVVVVVfaao',
  '.oCCfbffffbfaao.',
  '..oCCccccccaao..',
  'oddwddddddddwddo',
  'oDDDDDDDDDDDDDDo',
];
// Faces fill the visor of the classic and diver helmets (rows 6–11, columns 4–11) and stay inside it.
const FACES = {
  frog: [['wwggggww', 'wkggggkw', 'gggggggg', 'gFFFFFFg', 'gggggggg', '.gggggg.'], { g: '#6ad86a', F: '#2a7a3a', k: '#1a1a2a', w: '#ffffff' }],
  penguin: [['kkkkkkkk', 'kwwkkwwk', 'kwkwwkwk', 'kwwaawwk', '.wwwwww.', '..wwww..'], { k: '#2a2a3a', w: '#ffffff', a: '#ffb03a' }],
  panda: [['.wwwwww.', 'kkkwwkkk', 'kwkwwkwk', 'kkkwwkkk', 'wwwkkwww', '.wwwwww.'], { k: '#1a1a22', w: '#f4f4fa' }],
  pig: [['dp....pd', 'pppppppp', 'pkppppkp', 'ppPPPPpp', 'pPkPPkPp', '.ppPPpp.'], { p: '#ff9ab8', d: '#e0608a', P: '#ffc4d4', k: '#8a2a4a' }],
  chick: [['..yyyy..', 'yyyyyyyy', 'ykyyyyky', 'yyOOOOyy', 'yyyOOyyy', '.yyyyyy.'], { y: '#ffe04a', O: '#ff8a2a', k: '#1a1a22' }],
  bear: [['bb....bb', 'bbbbbbbb', 'bkbbbbkb', 'bbmmmmbb', 'bbmkkmbb', '.bbmmbb.'], { b: '#a8683a', m: '#e8c898', k: '#1a1a22' }],
};
const EARS = {
  cat: [[['oo..', 'oSo.', 'oeeo'], 0, 2], [['..oo', '.oSo', 'oeeo'], 0, 10]],
  bunny: [[['.oo.', 'oeeo', 'oeeo', 'oSSo'], 0, 3], [['.oo.', 'oeeo', 'oeeo', 'oSSo'], 0, 9]],
};

/** Put the look's face into the visor: only on glass cells, and the glint goes (the face has its own light).
 *  Each face colour gets a private key, so a face never recolours the helmet around it. */
function addFace(g, colors, face) {
  if (!FACES[face]) return g;
  const [art, faceColors] = FACES[face];
  const key = {};
  Object.keys(faceColors).forEach((ch, i) => { key[ch] = String.fromCharCode(0x100 + i); colors[key[ch]] = faceColors[ch]; });
  art.forEach((row, r) => [...row].forEach((ch, c) => {
    const cell = g[r + 6][c + 4];
    if (ch !== '.' && 'vVh'.includes(cell)) g[r + 6][c + 4] = key[ch];
  }));
  return g.map((row) => row.map((ch) => ('hV'.includes(ch) ? 'v' : ch)));
}
function stamp(g, art, r0, c0) {
  art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') g[r0 + r][c0 + c] = ch; }));
}
const STRIPES = { stripe: [7, 8], twin: [5, 6, 9, 10] };
/** Paint the stripe(s) of the look's shell choice over the given rows, on the cells listed in `over`. */
function stripe(g, kind, rows, over) {
  for (const r of rows) for (const c of STRIPES[kind] || []) if (over.includes(g[r][c])) g[r][c] = 't';
}

/** Astronaut helmet in the player's colour and look ({ helmet, face, ears, shell }). */
export function avatarURL(color, scale = 3, look = null) {
  const k = 'av' + color + scale + Object.values(normLook(look)).join();
  if (!cache.has(k)) cache.set(k, toURL(...avatarArt(color, look), scale));
  return cache.get(k);
}

/** The same helmet as a 16×16 array of colours (null = see-through), row by row: for drawing it into the scene. */
export function avatarPixels(color, look = null) {
  const [rows, colors] = avatarArt(color, look);
  return rows.flatMap((row) => [...row].map((ch) => colors[ch] || null));
}

function avatarArt(color, look) {
  const L = normLook(look);
  let g, colors;
  if (L.helmet === 'dark') {
    g = DARK.map((r) => [...r]);
    colors = { o: '#0a0a12', k: '#22222e', G: '#5a5a70', m: '#8a8aa0', R: lerpHex(color, '#ffffff', 0.35), r: color, q: lerpHex(color, '#000000', 0.4), S: '#22222e', t: '#5a5a70' };
    stripe(g, L.shell, [3, 4, 5, 6], 'kG'); // above the visor band only
  } else if (L.helmet === 'diver') {
    g = DIVER.map((r) => [...r]);
    colors = {
      o: '#4a2a08', c: '#c8902a', C: '#f0c860', a: '#8a5a14', b: '#fff0a0', f: lerpHex(color, '#000000', 0.2), S: '#c8902a', t: '#f4f4fa',
      v: '#1e2448', V: '#324088', h: '#c8d8ff', d: lerpHex(color, '#000000', 0.2), D: lerpHex(color, '#000000', 0.5), w: '#ffffff',
    };
    stripe(g, L.shell, [3, 4, 13], 'Cca');
    if (L.ears === 'none') stamp(g, ['......oooo......', '......obbo......'], 0, 0); // valve on top
    g = addFace(g, colors, L.face);
  } else if (L.helmet === 'knight') {
    g = CLASSIC.map((r) => [...r].map((ch) => ('fvVh'.includes(ch) ? 'c' : ch)));
    colors = { o: '#3a4254', c: '#b8c4d8', C: '#eef2fa', a: '#8a96ac', d: color, D: lerpHex(color, '#000000', 0.35), w: '#ffffff', k: '#1a1a2a', g: '#383c50', m: '#5c6480', P: color, p: lerpHex(color, '#000000', 0.35), S: '#b8c4d8', t: color }; // the collar and a chin band carry the player's colour
    stripe(g, L.shell, [3, 4, 5, 6], 'Cca'); // above the visor slit only
    stamp(g, ['dddddd'], 13, 5); // chin band
    if (L.ears === 'none') stamp(g, ['..PPPP..', '.PPPPPp.'], 0, 4); // plume, left off when there are ears; the dome's outline under it keeps it apart from the stripes
    // T-shaped visor slit with relief inside it: black at the top and left, dark greys lower and to the right
    stamp(g, ['kkkkkkkkkg', 'ggggkkgggm'], 7, 3);
    stamp(g, ['kg', 'kg', 'kg', 'gm'], 9, 7);
  } else {
    g = CLASSIC.map((r) => [...r]);
    colors = {
      o: lerpHex(color, '#000000', 0.6), c: color, C: lerpHex(color, '#ffffff', 0.45), a: lerpHex(color, '#000000', 0.25),
      f: lerpHex(color, '#000000', 0.45), v: '#1e2448', V: '#324088', h: '#c8d8ff',
      d: lerpHex(color, '#000000', 0.3), D: lerpHex(color, '#000000', 0.5), w: '#ffffff', S: color, t: '#f4f4fa',
    };
    stripe(g, L.shell, [3, 4, 5, 13], 'Cca');
    g = addFace(g, colors, L.face);
  }
  colors.e = '#ff9ac8'; // inside of the ears
  for (const [art, r, c] of EARS[L.ears] || []) stamp(g, art, r, c);
  return [g.map((row) => row.join('')), colors];
}

export function guestURL(scale = 3) {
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
