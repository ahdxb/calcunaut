// Time-of-day palettes. Day = pastel, dawn/dusk = sunset, night = starry.

const ROCKET_DAY = {
  o: '#2a2238', hi: '#ffffff', base: '#ecebf2', sh: '#bdb9cc', sh2: '#8f8aa4',
  acc: '#e8454a', accHi: '#ff8a7a', accSh: '#a8283a',
  glass: '#5ad0ff', glassHi: '#e0f8ff', frame: '#4a5878',
  eng: ['#c8c8d6', '#8e8ea4', '#5c5c72'],
};

export const PALETTES = {
  day: {
    key: 'day',
    sky: ['#4aa8f0', '#5cb2f3', '#70bdf6', '#86c9f8', '#9dd4fa', '#b6e0fb', '#cfebfc', '#e6f5fd'],
    stars: 0,
    sun: { kind: 'sun', x: 0.8, y: 0.12, r: 11, core: '#fffbe6', base: '#fff09a', halo: '#d6effd' },
    cloud: ['#ffffff', '#f0f8ff', '#cfe3f5'],
    far: ['#a6cdec', '#8fbbe2', '#f4f9ff'], // base, shade, snow
    near: ['#8ccf8a', '#74bb7a', '#5fa66c'],
    tree: ['#4aa85a', '#2f8044', '#6a4430'],
    grass: ['#9ade84', '#86cf76', '#72bf6a', '#5eac5e'],
    flowers: ['#ffffff', '#ffe066', '#ff8ab4'],
    snow: ['#ffffff', '#eef4fc', '#d8e4f4', '#c0d0e8'],
    concrete: ['#e6e2da', '#c8c2b8', '#9a948a', '#5e5a56'],
    tower: ['#ff9e6a', '#e8673e', '#b04428'],
    building: ['#f4f0e8', '#d8d2c8', '#aaa49a'],
    window: ['#bde8fa', '#7cc8ea'],
    windowLit: null,
    bird: '#3a4a6a',
    smoke: ['#ffffff', '#eceff6', '#c8ccd8'],
    rocket: ROCKET_DAY,
    hud: { on: '#ffd84a', off: '#c8c0d8', frame: '#5a3a2a', text: '#ffffff', textShadow: '#3a4a7a' },
    panel: {
      bg: '#fff4d6', fg: '#5a3a2a', muted: '#9a7a62', acc: '#ff5a90', btn: '#8ee0c8', btnFg: '#24483a',
      btnHi: '#c4f4e6', btnSh: '#58b89c', go: '#ff8ab4', goFg: '#ffffff', goHi: '#ffc0d8', goSh: '#d0507c',
      frame: '#5a3a2a', frame2: '#ffcf8a', ansBg: '#ffffff', good: '#3aa860', bad: '#e0484a',
    },
  },

  dusk: {
    key: 'dusk',
    sky: ['#24164a', '#35195a', '#4c1f68', '#6c2870', '#923470', '#b8446c', '#dc5c62', '#f07c5a', '#f8a05c', '#fcc46c'],
    stars: 40, starSpan: 0.3, starColors: ['#ffffff', '#d8b8f0'],
    sun: { kind: 'sunset', x: 0.28, y: 0.64, r: 22, core: '#fff4c8', base: '#ffd27a', halo: '#ffb070' },
    cloud: ['#ffd0a0', '#f8987a', '#b8587a'],
    far: ['#7a3c7a', '#5e2c66', '#f8b0a0'],
    near: ['#4c2a5e', '#3e2252', '#321a46'],
    tree: ['#2e1a42', '#221234', '#1a0e28'],
    grass: ['#4a3058', '#3e284e', '#342044', '#2a1a3a'],
    snow: ['#ffe4e8', '#f0c8d4', '#d0a4bc', '#a87c9c'],
    flowers: null,
    concrete: ['#c8a0a8', '#9a7888', '#6e5468', '#46344a'],
    tower: ['#f08a5a', '#b85a48', '#7a3a40'],
    building: ['#d0a8b0', '#a07c90', '#6e5470'],
    window: ['#ffc070', '#3a2a50'],
    windowLit: '#ffd27a',
    bird: '#24164a',
    smoke: ['#ffe0c8', '#d8a8a8', '#9a7090'],
    rocket: {
      o: '#2a1a38', hi: '#fff4e0', base: '#f2dcc8', sh: '#c89ca8', sh2: '#8c6a80',
      acc: '#e0484a', accHi: '#ff9a70', accSh: '#982840',
      glass: '#7fe0d8', glassHi: '#fff0c8', frame: '#4a3a5a',
      eng: ['#c8a8b0', '#8a7088', '#5a4860'],
    },
    hud: { on: '#ffd27a', off: '#4a3a5a', frame: '#1a1030', text: '#fff4d6', textShadow: '#24164a' },
    panel: {
      bg: '#1e1838', fg: '#f4ecd8', muted: '#a898b8', acc: '#ffb454', btn: '#e8743b', btnFg: '#1e1838',
      btnHi: '#ffa86a', btnSh: '#a8482a', go: '#ffd27a', goFg: '#1e1838', goHi: '#fff0b8', goSh: '#c8923a',
      frame: '#c99a4a', frame2: '#6a4a2a', ansBg: '#120c26', good: '#7fe0a0', bad: '#ff7070',
    },
  },

  night: {
    key: 'night',
    sky: ['#04041a', '#070822', '#0b0c2c', '#101236', '#151842', '#1b1f4e', '#22285c'],
    stars: 150, starSpan: 0.85, starColors: ['#ffffff', '#9aa0e0'],
    sun: { kind: 'moon', x: 0.2, y: 0.11, r: 12, core: '#fffbe8', base: '#ece6c8', shade: '#b8b090', halo: '#262a64' },
    cloud: ['#4a4e86', '#363a6c', '#262a52'],
    far: ['#1c1e48', '#151638', '#3a3e74'],
    near: ['#121432', '#0f1029', '#0c0d22'],
    tree: ['#0e1a2a', '#0a1220', '#08101a'],
    grass: ['#142438', '#111e30', '#0e1828', '#0b1320'],
    snow: ['#a4aed8', '#848ec0', '#666fa2', '#4c5484'],
    flowers: null,
    concrete: ['#5a6080', '#454a68', '#33374f', '#1e2034'],
    tower: ['#8a5a6a', '#6a4252', '#4a2e3e'],
    building: ['#4a5070', '#3a3f5c', '#2a2e46'],
    window: ['#ffd86a', '#1a1c30'],
    windowLit: '#ffd86a',
    beam: '#2c3070',
    bird: null,
    smoke: ['#a0a4c8', '#7a7ea4', '#555878'],
    rocket: {
      o: '#141428', hi: '#e8ecff', base: '#bcc0e0', sh: '#8488b0', sh2: '#5a5e88',
      acc: '#c03c58', accHi: '#e86a84', accSh: '#7a2440',
      glass: '#6ae0ff', glassHi: '#ffffff', frame: '#30385a',
      eng: ['#9a9cba', '#6a6c8a', '#44465e'],
    },
    hud: { on: '#ffd84a', off: '#2a2a5a', frame: '#000010', text: '#ffffff', textShadow: '#000010' },
    panel: {
      bg: '#0c0c28', fg: '#e0e4ff', muted: '#8088c0', acc: '#ffd84a', btn: '#3a5ae8', btnFg: '#ffffff',
      btnHi: '#7090ff', btnSh: '#1a2a98', go: '#ffd84a', goFg: '#0c0c28', goHi: '#fff0a0', goSh: '#c89a1a',
      frame: '#8a9ad8', frame2: '#2a2a5a', ansBg: '#000010', good: '#6ae08a', bad: '#ff6a6a',
    },
  },
};

export const SPACE = {
  bg: ['#06041a', '#0a0622', '#0e0a2c', '#120c34'],
  nebula: ['#22124a', '#341a62', '#4c2478', '#6a3290'],
  nebula2: ['#0e2440', '#143658', '#1c4a6e'],
  stars: ['#4a4a7a', '#9a9ad0', '#ffffff'],
  field: ['#e8fffb', '#8ef0e2', '#3ab8b0', '#1a6a78'],
  rock: ['#c8b8a8', '#8a7a6c', '#5a4c44', '#2a2228'],
  fire: ['#ffffff', '#fff2a0', '#ffb040', '#f05a28'],
  rocket: ROCKET_DAY,
};

/** Which palette fits the current local time. Dawn and dusk both use the sunset palette. */
export function timeOfDay(date = new Date()) {
  const h = date.getHours() + date.getMinutes() / 60;
  if (h >= 6 && h < 8.5) return 'dusk';
  if (h >= 8.5 && h < 18) return 'day';
  if (h >= 18 && h < 20.5) return 'dusk';
  return 'night';
}
