// Sunset Strikers — tuning knobs.
// All the numbers the match plays by live in this one file, grouped by what
// they govern, so a balance tweak never means hunting through game logic.

// The logical pitch. The canvas is scaled to fit the browser window, so
// these units are the game's own coordinate system, not screen pixels.
export const PITCH = {
  w: 960,          // playable width, goal line to goal line
  h: 600,          // playable height
  margin: 46,      // stands and run-off around the grass
  goalDepth: 26,   // how deep the net box is drawn
  goalHalf: 52,    // half the width of the goal mouth
  playerR: 13,     // player disc radius
  ballR: 8,        // ball radius
};

// Match flow. `seconds` is the default; ?t=N in the URL plays a friendly
// of N seconds instead.
export const MATCH = {
  seconds: 120,
  goalBanner: 1.6, // seconds the GOAL banner stays up before the restart
  kickoffWait: 0.9, // seconds of "ready" after each kick-off
};

// How players run. `drag` is the fraction of velocity kept each second
// while coasting to a stop; stamina drains only while sprinting.
export const MOVE = {
  walk: 205,
  sprint: 295,
  accel: 1500,
  drag: 0.86,
  stamina: 100,
  drain: 34, // per second of sprinting
  regen: 22, // per second of not sprinting
};

// How the ball behaves once it leaves a foot.
export const BALL = {
  drag: 0.55,       // rolling resistance, per second
  stopBelow: 6,     // slower than this and the ball is dead still
  dribbleGap: 20,   // how far ahead of its carrier the ball rides
  shotFull: 620,    // shot speed at full charge
  shotTap: 260,     // shot speed on a quick tap
  passSpeed: 400,
  tackleWait: 0.9,  // cooldown after a tackle, both ways
  winRadius: 22,    // how close a player must be to win a loose ball
};

// How the computer players think.
export const BRAIN = {
  thinkEvery: 0.12, // seconds between AI decisions
  shootWithin: 250, // opponents shoot inside this distance to goal
  shootWait: 2.0,   // cooldown between AI shots
  keeperOffLine: 34, // how far off the line the keeper stands
  keeperRush: 330,  // keeper's top speed when rushing a shooter
};

export const TEAMS = {
  home: {
    name: 'Ember FC',
    tag: 'EMB',
    shirt: '#e8492f',
    shirtDark: '#a92c17',
    trim: '#ffd166',
    dir: 1, // attacks toward the right-hand goal
  },
  away: {
    name: 'Azure FC',
    tag: 'AZU',
    shirt: '#2f7de8',
    shirtDark: '#1a4f9e',
    trim: '#bfe3ff',
    dir: -1, // attacks toward the left-hand goal
  },
};

// The shape of each team: one keeper, two defenders, two forwards.
// `fx` is measured from the team's own goal line toward halfway, as a
// fraction of half the pitch; `fy` is a fraction of the pitch height.
export const LINEUP = [
  { role: 'GK', fx: 0.03, fy: 0.50, shirt: 1 },
  { role: 'DF', fx: 0.22, fy: 0.28, shirt: 2 },
  { role: 'DF', fx: 0.22, fy: 0.72, shirt: 3 },
  { role: 'FW', fx: 0.42, fy: 0.32, shirt: 7 },
  { role: 'FW', fx: 0.42, fy: 0.68, shirt: 9 },
];

export const STRIPES = 12; // mowing stripes across the grass
