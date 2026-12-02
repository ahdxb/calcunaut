// Rare things to spot on the way up, the facts that go with them, and the calendar that decides what can appear.

/** Everything that can go in a player's Spotter's log, in the order the log shows them. */
export const SIGHTINGS = [
  {
    id: 'santa',
    name: "Santa's sleigh",
    hint: 'Look up in December, before Christmas.',
    fact: "Every Christmas Eve since 1955, air-defence radar teams have 'tracked' Santa's sleigh for children all around the world.",
  },
  {
    id: 'wxballoon',
    name: 'Weather balloon',
    hint: 'Fly past 25 km.',
    fact: 'Weather balloons carry instruments up to about 35 km. The air is so thin up there that the balloon swells to about 4 times wider, then pops! A parachute brings the instruments back down.',
  },
  {
    id: 'shootingstar',
    name: 'Shooting star',
    hint: 'Climb above 75 km.',
    fact: 'Shooting stars are not stars at all! They are specks of space dust, often smaller than a grain of sand, burning up 80 to 100 km above the ground.',
  },
  {
    id: 'aurora',
    name: 'Aurora',
    hint: 'Get close to the edge of space.',
    fact: 'Auroras are glowing curtains of light. They appear when tiny particles from the Sun crash into the air high above the North and South Poles.',
  },
  {
    id: 'sattrain',
    name: 'Satellite train',
    hint: 'Look around just after reaching space.',
    fact: 'Newly launched satellites often fly in a neat line, like a string of pearls. More than 10,000 working satellites now circle the Earth.',
  },
  {
    id: 'comet',
    name: 'Comet',
    hint: 'Keep flying through space.',
    fact: 'A comet is a dirty snowball of ice and dust. Its tail always points away from the Sun, even when the comet is flying away from it!',
  },
  {
    id: 'galaxy',
    name: 'Galaxy',
    hint: 'Keep flying through space.',
    fact: 'A galaxy is a giant family of billions of stars. Light from the Andromeda galaxy takes 2.5 million years to reach us.',
  },
  {
    id: 'ufo',
    name: 'UFO',
    hint: 'Get 5 answers right in a row in space.',
    fact: 'UFO means Unidentified Flying Object. Nobody has found aliens yet, but scientists keep listening for them with giant radio telescopes.',
  },
];

export const sightingById = (id) => SIGHTINGS.find((s) => s.id === id);

/** Today's date. Add ?date=2026-12-24 to the URL to try other seasons. */
export function today() {
  const q = typeof location !== 'undefined' && new URLSearchParams(location.search).get('date');
  const d = q ? new Date(q + 'T12:00:00') : new Date();
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

/** Which seasonal decorations are out on this date. */
export function season(date = today()) {
  const m = date.getMonth(), d = date.getDate();
  return {
    snow: m === 11 || m <= 1, // December to February
    lights: m === 11, // string lights on the launch tower
    santa: m === 11 && d <= 25,
  };
}
