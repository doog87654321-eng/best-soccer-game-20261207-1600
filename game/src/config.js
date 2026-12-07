// Sunset Strikers — every tuning number lives in this one file.
// Change a value here and the whole game retunes; no other file holds a magic number.
export const CONFIG = {
  canvas: { width: 1280, height: 720 },

  // The pitch, in canvas pixels. Goals sit on the left and right edges.
  pitch: { x: 150, y: 150, width: 980, height: 480 },
  goal: { depth: 26, mouth: 150 },
  // Stands wrap the pitch on all four sides; the crowd lives in these bands.
  stands: { top: { y: 118, height: 28 }, bottom: { y: 634, height: 36 }, side: { width: 40 } },

  match: {
    seconds: 120, // default match length; ?t=<seconds> shortens it for testing
    kickoffPause: 1.0, // whistle-to-play pause after a kickoff
    goalCelebration: 2.4, // how long the GOAL banner stays up
    maxDelta: 0.05, // clamp on a single frame's dt, so tabbing away cannot teleport the ball
  },

  teams: {
    home: { name: 'Ember FC', short: 'EMBER', main: '#ff5a2a', dark: '#c93a12', light: '#ffb199', text: '#ffffff' },
    away: { name: 'Azure FC', short: 'AZURE', main: '#2f7fe0', dark: '#1c54a8', light: '#a8c8f5', text: '#ffffff' },
  },

  ball: {
    radius: 7,
    groundFriction: 0.85, // exponential damping per second while rolling
    airFriction: 0.25, // damping while the ball is lofted
    stopSpeed: 12, // below this the ball is treated as stopped
    claimRadius: 22, // a player this close to a settled loose ball takes it
    claimMaxHeight: 16, // the ball must be this low to be claimed
    gravity: 980, // pulls a lofted ball back to the grass
  },

  player: {
    radius: 13,
    baseSpeed: 215, // pixels per second at full tilt
    accel: 1500, // how fast a player gets up to speed
    dribbleFactor: 0.88, // carrying the ball is slightly slower
    sprintMultiplier: 1.42,
    sprintDrain: 26, // stamina per second while sprinting
    sprintRegen: 15, // stamina per second while not sprinting
    staminaMax: 100,
    tackleRadius: 30, // an opponent this close starts a steal (must clear the 25px players keep apart)
    tackleTime: 0.38, // continuous contact needed to win the ball
    receiveImmunity: 0.6, // seconds after receiving during which a tackle cannot land
    passLockout: 0.9, // seconds after kicking before the kicker may claim the ball again
    gkRushDistance: 200, // a loose ball this close to goal pulls the keeper out
    gkRushLimit: 95, // how far off his line the keeper will come
    gkSpeed: 280,
    presserSpeed: 1.25, // pressing opponents run slightly faster than the carrier
    aiPressers: 2, // opponents who chase the carrier at once
  },

  shooting: {
    chargeTime: 0.85, // seconds of holding Space to reach full power
    minSpeed: 560,
    maxSpeed: 1020,
    minLift: 130, // upward velocity of a soft shot
    maxLift: 320, // upward velocity of a full-power shot
    aimStep: 55, // how far up/down aim moves the target point in the goal
  },

  passing: {
    speed: 560,
    leadTime: 0.28, // pass to where the receiver will be, not where they are
    forwardWeight: 2.0,
    distanceWeight: 0.35,
    opennessWeight: 1.6,
  },

  crowd: { dots: 620, exciteTime: 2.6 },

  effects: {
    shakeTime: 0.5,
    shakePixels: 7,
    confetti: 90,
  },

  colors: {
    skyTop: '#241448',
    skyMid: '#7a2d63',
    skyLow: '#ff7e47',
    horizon: '#ffc46b',
    sun: '#ffd98a',
    grassA: '#3f9e57',
    grassB: '#37914e',
    apron: '#2c7a40',
    line: '#f4f8f0',
    stand: '#3a2b52',
    standRoof: '#2a1e3d',
    board: '#171226',
    boardEdge: '#ffb199',
  },
};

// Formation spots, as fractions of the pitch from the team's own goal (0)
// toward the opponent's goal (1), and across the pitch (0 = top, 1 = bottom).
// The home team attacks to the right; the away team's spots are mirrored.
export const FORMATION = {
  GK: [[0.055, 0.5]],
  DF: [[0.26, 0.26], [0.26, 0.74]],
  FW: [[0.56, 0.3], [0.56, 0.7]],
};

export const SHIRT_NUMBERS = { GK: [1], DF: [4, 5], FW: [9, 10] };
