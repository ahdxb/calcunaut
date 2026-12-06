// Stops on the voyage: places where the rocket docks, the timers rest, a short story plays in full-pane
// pictures (js/render/story.js) and the player solves one problem with no time limit.

const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** How fast the story's words are typed, in characters a second. */
export const CPS = 42;
/** Points for solving a stop's problem: straight away, after one hint or miss, after more. Skipping earns none. */
export const STOP_BONUS = [200, 100, 50];

/**
 * Each stop: name and fact for the logbook, who speaks, the story (pictures and lines; `first` is true on a
 * player's first visit), the lines after the problem, the stamp it earns, the time-skip card shown on leaving,
 * and one problem maker per mission (keyed by the mission's id in js/exercises.js).
 * A problem: say = the crew's line (capitals; the pixel font has no comma, apostrophe or % sign), text = the
 * problem on the card, answer (a whole number, for the keypad), two hints, the worked answer, and art = what
 * the cargo picture shows.
 */
export const STOPS = {
  iss: {
    id: 'iss',
    name: 'Special delivery',
    hint: 'Dock at the Space Station and help its crew.',
    fact: 'The International Space Station flies about 400 km above the Earth. Cargo ships bring its crew air, water and food.',
    who: 'Commander Maya',
    story: (first) => [
      ...(first ? [{ picture: 'hatch', text: 'Docking complete. The hatch swings open. Someone is waiting...' }] : []),
      { picture: 'face', who: true, text: first ? 'Welcome aboard, Calcunaut! You arrived just in time.' : 'Good to see you again, Calcunaut! We need your help.' },
    ],
    problemPicture: 'cargo',
    thanks: (name) => `Perfect! Thank you, ${name || 'Calcunaut'}.`,
    skipped: 'Next time, then. Fly safe, Calcunaut!',
    stamp: ['ISS', '400'],
    later: { main: '3 DAYS LATER...', sub: '384 400 KM FROM HOME', clock: 'DAY 3' },
    problems: {
      laika() {
        const need = R(6, 10), have = R(2, need - 2);
        return {
          say: `We need ${need} air tanks. We only have ${have}!`,
          text: `The station needs ${need} air tanks. It has ${have}. How many more tanks must you unload?`,
          answer: need - have,
          hints: ['Count the empty places on the rack.', `${have} + ? = ${need}`],
          solution: `${have} + ${need - have} = ${need}, so ${need - have} more tanks.`,
          art: { kind: 'slots', need, have },
        };
      },
      gagarin() {
        const have = R(6, 11), bring = R(5, 9), used = R(3, 6);
        return {
          say: `You brought ${bring} tanks? Good. We use ${used} today.`,
          text: `The station has ${have} air tanks. You unload ${bring} more. Then the crew uses ${used}. How many tanks are left?`,
          answer: have + bring - used,
          hints: ['Do it in two steps. First add the new tanks.', `${have} + ${bring} = ${have + bring}. Now take away ${used}.`],
          solution: `${have} + ${bring} = ${have + bring}, then ${have + bring} − ${used} = ${have + bring - used}.`,
          art: { kind: 'cargo', have, bring },
        };
      },
      tereshkova() {
        const crates = R(3, 6), per = pick([4, 5, 6, 8]), have = R(5, 12);
        return {
          say: `${crates} crates of ${per}! And ${have} on our rack.`,
          text: `You bring ${crates} crates. Each crate holds ${per} air tanks. The station already has ${have}. How many tanks does it have now?`,
          answer: crates * per + have,
          hints: ['First find how many tanks are in the crates.', `${crates} × ${per} = ${crates * per}. Now add the ${have} on the rack.`],
          solution: `${crates} × ${per} = ${crates * per}, then ${crates * per} + ${have} = ${crates * per + have}.`,
          art: { kind: 'crates', crates, per, have },
        };
      },
      armstrong() {
        const crew = pick([4, 6, 8]), days = pick([12, 15, 18, 24, 30]);
        return {
          say: 'How many tanks for the next crew? Help us plan!',
          text: `One air tank lasts one astronaut 3 days. ${crew} astronauts will stay ${days} days. How many tanks do they need?`,
          answer: (crew * days) / 3,
          hints: [`How many tanks does one astronaut need for ${days} days?`, `${days} ÷ 3 = ${days / 3} tanks each. Now multiply by ${crew} astronauts.`],
          solution: `${days} ÷ 3 = ${days / 3} tanks each, then ${days / 3} × ${crew} = ${(crew * days) / 3}.`,
          art: { kind: 'board', lines: [`CREW: ${crew}`, `STAY: ${days} DAYS`, '1 TANK = 3 DAYS'] },
        };
      },
      musk() {
        const [crew, d] = pick([[6, 4], [3, 2]]), tanks = 4 * R(6, 12), kept = (tanks * 3) / 4;
        return {
          say: 'We keep a quarter in reserve. How long will the rest last?',
          text: `You deliver ${tanks} air tanks. The crew keeps 25% in reserve. One tank lasts one astronaut ${d} days. For how many days can the other tanks supply a crew of ${crew}?`,
          answer: (kept * d) / crew,
          hints: ['First take away the reserve: 25% is one quarter.', `${kept} tanks × ${d} days = ${kept * d} days for one astronaut. Share them between ${crew}.`],
          solution: `${tanks} − ${tanks / 4} = ${kept} tanks, ${kept} × ${d} = ${kept * d}, then ${kept * d} ÷ ${crew} = ${(kept * d) / crew} days.`,
          art: { kind: 'board', lines: [`DELIVERY: ${tanks}`, 'RESERVE: 1/4', `1 TANK = ${d} DAYS`, `CREW: ${crew}`] },
        };
      },
      quill() {
        const crates = pick([12, 14, 15, 16]), per = pick([12, 15, 18]), total = crates * per;
        return {
          say: 'We use 3 tanks every 2 days. How long will this last?',
          text: `You deliver ${crates} crates of ${per} air tanks. The crew uses 3 tanks every 2 days. How many days will the delivery last?`,
          answer: (total * 2) / 3,
          hints: [`First the total: ${crates} × ${per}.`, `${total} tanks. Every 3 tanks give 2 days: divide by 3, then double.`],
          solution: `${crates} × ${per} = ${total}, ${total} ÷ 3 = ${total / 3}, then ${total / 3} × 2 = ${(total * 2) / 3} days.`,
          art: { kind: 'board', lines: [`CRATES: ${crates}`, `TANKS A CRATE: ${per}`, '3 TANKS = 2 DAYS'] },
        };
      },
    },
  },
};

export const STOP_LIST = Object.values(STOPS);
