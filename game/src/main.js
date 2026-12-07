// Sunset Strikers — game loop, match states, possession, shooting, passing,
// tackling, goals and the debug handle the play-test reads.
import { CONFIG, FORMATION, SHIRT_NUMBERS } from './config.js';
import { InputTracker } from './input.js';
import { createBall, createPlayer, stepBall, stepPlayer, separatePlayers, clamp, distance } from './physics.js';
import { choosePassTarget, kickBallTo, updateAi } from './ai.js';
import { SoundBank } from './audio.js';
import { drawScene } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const matchSeconds = clamp(Number(params.get('t') || params.get('duration') || CONFIG.match.seconds) || CONFIG.match.seconds, 5, 600);

// Seeded random, so the crowd and clouds look the same every load.
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildCrowd() {
  const rng = mulberry32(20261207);
  const palette = ['#d8cfe8', '#b9a8d0', '#8f7fb0', '#ff9d7a', '#7fb2ff', '#ffd23e', '#e8e2f2', '#6f5f8f'];
  const dots = [];
  const top = CONFIG.stands.top;
  const bottom = CONFIG.stands.bottom;
  const side = CONFIG.stands.side.width;
  const { pitch } = CONFIG;
  for (let i = 0; i < CONFIG.crowd.dots; i++) {
    const band = rng();
    let x;
    let y;
    if (band < 0.32) {
      x = pitch.x - side + rng() * (pitch.width + side * 2);
      y = top.y + 3 + rng() * (top.height - 7);
    } else if (band < 0.64) {
      x = pitch.x - side + rng() * (pitch.width + side * 2);
      y = bottom.y + 3 + rng() * (bottom.height - 7);
    } else if (band < 0.82) {
      x = pitch.x - side + 3 + rng() * (side - 7);
      y = pitch.y + rng() * pitch.height;
    } else {
      x = pitch.x + pitch.width + 3 + rng() * (side - 7);
      y = pitch.y + rng() * pitch.height;
    }
    dots.push({ x, y, color: palette[Math.floor(rng() * palette.length)], phase: rng() * Math.PI * 2 });
  }
  return dots;
}

function buildClouds() {
  return [
    { x: 240, y: 42, speed: 6 },
    { x: 620, y: 70, speed: 4 },
    { x: 1120, y: 30, speed: 8 },
  ];
}

function buildPlayers() {
  const players = [];
  const { pitch } = CONFIG;
  for (const team of ['home', 'away']) {
    for (const role of ['GK', 'DF', 'FW']) {
      const spots = FORMATION[role];
      const count = role === 'GK' ? 1 : 2;
      for (let i = 0; i < count; i++) {
        const spot = spots[role === 'GK' ? 0 : i];
        let fx = spot[0];
        if (team === 'away') fx = 1 - fx;
        const x = pitch.x + fx * pitch.width;
        const y = pitch.y + spot[1] * pitch.height;
        const player = createPlayer(team, role, SHIRT_NUMBERS[role][i], x, y);
        player.face = team === 'home' ? 0 : Math.PI;
        players.push(player);
      }
    }
  }
  return players;
}

const state = {
  phase: 'title', // title | kickoff | play | goal | fulltime
  phaseTime: 0,
  paused: false,
  time: 0, // wall-clock time since load, drives blinking and clouds
  clock: matchSeconds,
  score: { home: 0, away: 0 },
  stats: { homeShots: 0, awayShots: 0, homePasses: 0, awayPasses: 0, homeTackles: 0, awayTackles: 0 },
  players: buildPlayers(),
  ball: createBall(CONFIG.pitch.x + CONFIG.pitch.width / 2, CONFIG.pitch.y + CONFIG.pitch.height / 2),
  controlled: null,
  shotCharge: 0,
  charging: false,
  particles: [],
  crowd: buildCrowd(),
  clouds: buildClouds(),
  shake: 0,
  crowdExcite: 0,
  lastScorerName: '',
  kickoffTeam: 'home',
  keeperWonAt: 0,
  aiShootTimer: 0,
  error: null,
};

const input = new InputTracker(canvas);
const sounds = new SoundBank();
window.addEventListener('error', (event) => {
  state.error = String(event.message || event.error || 'window error');
});

function nearestHomeToBall() {
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== 'home' || p.role === 'GK') continue;
    const d = distance(p.x, p.y, state.ball.x, state.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best || state.players.find((p) => p.team === 'home');
}

function placeForKickoff(kickoffTeam) {
  const { pitch } = CONFIG;
  for (const player of state.players) {
    // Kickoff spots use the plain formation, not the ball-shifted one.
    const spots = FORMATION[player.role];
    const index = player.role === 'GK' ? 0 : player.number % 2 === 0 ? 1 : 0;
    const base = spots[Math.min(index, spots.length - 1)];
    let fx = base[0];
    if (player.team === 'away') fx = 1 - fx;
    player.x = pitch.x + fx * pitch.width;
    player.y = pitch.y + base[1] * pitch.height;
    player.vx = 0;
    player.vy = 0;
    player.pressTime = 0;
    player.stamina = CONFIG.player.staminaMax;
  }
  // The kicking team's forwards start beside the ball.
  const midY = pitch.y + pitch.height / 2;
  const kickers = state.players.filter((p) => p.team === kickoffTeam && p.role === 'FW');
  if (kickers[0]) {
    kickers[0].x = pitch.x + pitch.width / 2 - (kickoffTeam === 'home' ? 26 : -26);
    kickers[0].y = midY;
  }
  if (kickers[1]) {
    kickers[1].x = pitch.x + pitch.width / 2 - (kickoffTeam === 'home' ? 70 : -70);
    kickers[1].y = midY + (kickoffTeam === 'home' ? -40 : 40);
  }
  state.ball = createBall(pitch.x + pitch.width / 2, midY);
  state.ball.owner = kickers[0] || null;
  state.controlled = kickoffTeam === 'home' ? kickers[0] : nearestHomeToBall();
  state.shotCharge = 0;
  state.charging = false;
}

function startKickoff(kickoffTeam) {
  state.kickoffTeam = kickoffTeam;
  placeForKickoff(kickoffTeam);
  state.phase = 'kickoff';
  state.phaseTime = 0;
  state.paused = false;
  sounds.whistle(1);
}

function resetMatch() {
  state.score = { home: 0, away: 0 };
  state.stats = { homeShots: 0, awayShots: 0, homePasses: 0, awayPasses: 0, homeTackles: 0, awayTackles: 0 };
  state.clock = matchSeconds;
  state.particles = [];
  state.crowdExcite = 0;
  state.shake = 0;
  startKickoff('home');
}

function spawnConfetti(x, y, team) {
  const colors = team === 'home'
    ? ['#ff5a2a', '#ffd23e', '#ffffff', '#ffb199']
    : ['#2f7fe0', '#a8c8f5', '#ffffff', '#ffd23e'];
  for (let i = 0; i < CONFIG.effects.confetti; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 90 + Math.random() * 320;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 120,
      life: 0.9 + Math.random() * 0.9,
      maxLife: 1.8,
      color: colors[i % colors.length],
    });
  }
}

function onGoal(scoringTeam) {
  state.score[scoringTeam] += 1;
  state.lastScorerName = CONFIG.teams[scoringTeam].name;
  state.phase = 'goal';
  state.phaseTime = 0;
  state.crowdExcite = 1;
  state.shake = CONFIG.effects.shakeTime;
  const goalX = scoringTeam === 'home' ? CONFIG.pitch.x + CONFIG.pitch.width : CONFIG.pitch.x;
  spawnConfetti(goalX, CONFIG.pitch.y + CONFIG.pitch.height / 2, scoringTeam);
  sounds.cheer();
  sounds.whistle(1);
}

function onFullTime() {
  state.phase = 'fulltime';
  state.phaseTime = 0;
  state.ball.owner = null;
  state.ball.vx = 0;
  state.ball.vy = 0;
  sounds.whistle(2);
  if (state.score.home !== state.score.away) state.crowdExcite = 0.8;
}

function giveBallTo(player, now) {
  state.ball.owner = player;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.immuneUntil = now + CONFIG.player.receiveImmunity;
  state.ball.lastKicker = null;
  if (player.role === 'GK') state.keeperWonAt = now;
  if (player.team === 'home') state.controlled = player;
  else if (state.controlled && state.controlled.team === 'home') state.controlled = nearestHomeToBall();
}

function tryClaimLooseBall(now) {
  const ball = state.ball;
  if (ball.owner || ball.z > CONFIG.ball.claimMaxHeight) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  let best = null;
  let bestD = Infinity;
  for (const player of state.players) {
    if (ball.lastKicker === player && now < ball.lockoutUntil) continue;
    // A ball flying in too hot to trap — unless you are the keeper, whose job is to catch it.
    if (speed > 700 && player.role !== 'GK') continue;
    const d = distance(player.x, player.y, ball.x, ball.y);
    if (d < CONFIG.ball.claimRadius && d < bestD) {
      bestD = d;
      best = player;
    }
  }
  if (best) giveBallTo(best, now);
}

function tryTackles(dt, now) {
  const ball = state.ball;
  const carrier = ball.owner;
  if (!carrier) return;
  for (const foe of state.players) {
    if (foe.team === carrier.team) continue;
    const d = distance(foe.x, foe.y, carrier.x, carrier.y);
    if (d < CONFIG.player.tackleRadius && now > ball.immuneUntil) {
      foe.pressTime += dt;
      if (foe.pressTime >= CONFIG.player.tackleTime) {
        foe.pressTime = 0;
        state.stats[foe.team === 'home' ? 'homeTackles' : 'awayTackles'] += 1;
        sounds.thud();
        giveBallTo(foe, now);
        return;
      }
    } else {
      foe.pressTime = Math.max(0, foe.pressTime - dt * 2);
    }
  }
}

function shoot(now) {
  const player = state.controlled;
  const ball = state.ball;
  if (!player || ball.owner !== player) return;
  const charge = state.shotCharge;
  const dir = player.team === 'home' ? 1 : -1;
  const goalX = dir > 0 ? CONFIG.pitch.x + CONFIG.pitch.width : CONFIG.pitch.x;
  const midY = CONFIG.pitch.y + CONFIG.pitch.height / 2;
  const aim = input.aimDirection();
  const targetY = midY + aim * CONFIG.shooting.aimStep * (0.6 + 0.4 * charge);
  const speed = CONFIG.shooting.minSpeed + (CONFIG.shooting.maxSpeed - CONFIG.shooting.minSpeed) * charge;
  const dx = goalX - ball.x;
  const dy = targetY - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = CONFIG.shooting.minLift + (CONFIG.shooting.maxLift - CONFIG.shooting.minLift) * charge;
  ball.lastKicker = player;
  ball.lockoutUntil = now + CONFIG.player.passLockout;
  state.stats[player.team === 'home' ? 'homeShots' : 'awayShots'] += 1;
  state.shotCharge = 0;
  state.charging = false;
  sounds.kick(charge);
}

function passBall(now) {
  const player = state.controlled;
  const ball = state.ball;
  if (!player || ball.owner !== player) return;
  const target = choosePassTarget(state, player);
  if (!target) return;
  const tx = target.x + target.vx * CONFIG.passing.leadTime;
  const ty = target.y + target.vy * CONFIG.passing.leadTime;
  kickBallTo(state, player, tx, ty, CONFIG.passing.speed, now);
  state.stats[player.team === 'home' ? 'homePasses' : 'awayPasses'] += 1;
  state.controlled = target;
  sounds.kick(0.25);
}

function switchPlayer() {
  const home = state.players
    .filter((p) => p.team === 'home' && p.role !== 'GK')
    .sort((a, b) => distance(a.x, a.y, state.ball.x, state.ball.y) - distance(b.x, b.y, state.ball.x, state.ball.y));
  if (home.length === 0) return;
  const current = home.indexOf(state.controlled);
  state.controlled = home[(current + 1) % home.length];
  sounds.click();
}

function updateControlled(dt, now) {
  const player = state.controlled;
  if (!player) return;
  const axes = input.moveAxes();
  const sprinting = input.isSprinting() && player.stamina > 1 && (axes.x !== 0 || axes.y !== 0);
  if (sprinting) player.stamina = Math.max(0, player.stamina - CONFIG.player.sprintDrain * dt);
  else player.stamina = Math.min(CONFIG.player.staminaMax, player.stamina + CONFIG.player.sprintRegen * dt);
  let speed = player.speed * (sprinting ? CONFIG.player.sprintMultiplier : 1);
  if (state.ball.owner === player) speed *= CONFIG.player.dribbleFactor;
  stepPlayer(player, axes.x, axes.y, dt, speed);
  const moving = Math.hypot(player.vx, player.vy) > 24;
  if (moving) player.face = Math.atan2(player.vy, player.vx);
  else if (state.ball.owner === player) player.face = player.team === 'home' ? 0 : Math.PI;
}

// A carried ball over the goal line inside the mouth is a goal too:
// the carrier can walk it in, so the line is checked for owned balls as well.
function ownedBallCrossedLine() {
  const ball = state.ball;
  const { pitch, goal } = CONFIG;
  const midY = pitch.y + pitch.height / 2;
  const inMouth = Math.abs(ball.y - midY) < goal.mouth / 2 - ball.radius * 0.4;
  if (!inMouth) return null;
  if (ball.x + ball.radius > pitch.x + pitch.width) return 'home';
  if (ball.x - ball.radius < pitch.x) return 'away';
  return null;
}

// An AI carrier shoots when close to goal and lays the ball off when pressed.
function aiShoot(player, now) {
  const ball = state.ball;
  const dir = player.team === 'home' ? 1 : -1;
  const goalX = dir > 0 ? CONFIG.pitch.x + CONFIG.pitch.width : CONFIG.pitch.x;
  const midY = CONFIG.pitch.y + CONFIG.pitch.height / 2;
  const targetY = midY + (Math.random() * 2 - 1) * 75;
  const speed = 760 + Math.random() * 220;
  const dx = goalX - ball.x;
  const dy = targetY - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = 90 + Math.random() * 130;
  ball.lastKicker = player;
  ball.lockoutUntil = now + CONFIG.player.passLockout;
  state.stats[player.team === 'home' ? 'homeShots' : 'awayShots'] += 1;
  sounds.kick(0.7);
}

function updateAiCarrier(dt, now) {
  const owner = state.ball.owner;
  if (!owner || owner === state.controlled) return;
  const { pitch } = CONFIG;
  const midY = pitch.y + pitch.height / 2;
  const goalX = owner.team === 'home' ? pitch.x + pitch.width : pitch.x;
  const dGoal = distance(owner.x, owner.y, goalX, midY);
  state.aiShootTimer -= dt;
  if (dGoal < 260 && state.aiShootTimer <= 0) {
    aiShoot(owner, now);
    state.aiShootTimer = 1.4;
    return;
  }
  const pressed = state.players.some((p) => p.team !== owner.team && distance(p.x, p.y, owner.x, owner.y) < 46);
  if (pressed && state.aiShootTimer <= 0) {
    const target = choosePassTarget(state, owner);
    if (target) {
      kickBallTo(state, owner, target.x + target.vx * CONFIG.passing.leadTime, target.y + target.vy * CONFIG.passing.leadTime, CONFIG.passing.speed, now);
      state.stats[owner.team === 'home' ? 'homePasses' : 'awayPasses'] += 1;
      state.aiShootTimer = 1.0;
    }
  }
}

function updatePlay(dt, now) {
  state.clock -= dt;
  if (state.clock <= 0) {
    state.clock = 0;
    onFullTime();
    return;
  }
  // Shooting: hold Space to charge, release to shoot.
  if (input.wasPressed('Space') && state.ball.owner === state.controlled && !state.charging) {
    state.charging = true;
    state.shotCharge = 0;
  }
  if (state.charging) {
    if (input.isDown('Space')) {
      state.shotCharge = Math.min(1, state.shotCharge + dt / CONFIG.shooting.chargeTime);
    } else {
      shoot(now);
    }
  }
  if (input.wasPressed('KeyX')) passBall(now);
  if (input.wasPressed('Tab')) switchPlayer();

  updateControlled(dt, now);
  updateAi(state, dt, now);
  updateAiCarrier(dt, now);
  separatePlayers(state.players);

  // The ball rides with its owner; otherwise it rolls free.
  if (state.ball.owner) {
    const owner = state.ball.owner;
    state.ball.x = owner.x + Math.cos(owner.face) * 16;
    state.ball.y = owner.y + Math.sin(owner.face) * 16;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    const walkedIn = ownedBallCrossedLine();
    if (walkedIn) {
      onGoal(walkedIn);
      return;
    }
  } else {
    const scorer = stepBall(state.ball, dt);
    if (scorer) {
      onGoal(scorer);
      return;
    }
    tryClaimLooseBall(now);
  }
  tryTackles(dt, now);

  // Facing for AI players follows their motion.
  for (const player of state.players) {
    if (player === state.controlled) continue;
    if (Math.hypot(player.vx, player.vy) > 24) player.face = Math.atan2(player.vy, player.vx);
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function update(dt, now) {
  state.time += dt;
  for (const cloud of state.clouds) {
    cloud.x += cloud.speed * dt;
    if (cloud.x > canvas.width + 80) cloud.x = -80;
  }
  state.crowdExcite = Math.max(0, state.crowdExcite - dt / CONFIG.crowd.exciteTime);
  state.shake = Math.max(0, state.shake - dt / CONFIG.effects.shakeTime);
  updateParticles(dt);

  // Clicks: start from the title, or pick a teammate mid-match.
  const click = input.takeClick();
  if (click) {
    sounds.ensure();
    if (state.phase === 'title') {
      sounds.click();
      resetMatch();
    } else if (state.phase === 'play') {
      for (const player of state.players) {
        if (player.team !== 'home') continue;
        if (distance(click.x, click.y, player.x, player.y) < 28) {
          state.controlled = player;
          sounds.click();
          break;
        }
      }
    }
  }
  if (input.wasPressed('Enter')) {
    sounds.ensure();
    if (state.phase === 'title') {
      sounds.click();
      resetMatch();
    }
  }
  if (input.wasPressed('KeyP') && (state.phase === 'play' || state.phase === 'kickoff')) {
    state.paused = !state.paused;
  }
  if (input.wasPressed('KeyR') && state.phase !== 'title') {
    sounds.ensure();
    resetMatch();
    input.endFrame();
    return;
  }
  if (state.paused) {
    input.endFrame();
    return;
  }

  state.phaseTime += dt;
  if (state.phase === 'kickoff' && state.phaseTime >= CONFIG.match.kickoffPause) {
    state.phase = 'play';
    state.phaseTime = 0;
  } else if (state.phase === 'goal' && state.phaseTime >= CONFIG.match.goalCelebration) {
    const conceding = state.lastScorerName === CONFIG.teams.home.name ? 'away' : 'home';
    startKickoff(conceding);
  } else if (state.phase === 'play') {
    updatePlay(dt, now);
  }
  input.endFrame();
}

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min((nowMs - last) / 1000, CONFIG.match.maxDelta);
  last = nowMs;
  const now = nowMs / 1000;
  update(dt, now);
  drawScene(ctx, state);
  requestAnimationFrame(frame);
}

// Debug handle for the automated play-test: live phase, score, controlled
// player, ball and stats. Read-only from the outside.
window.__game = {
  get state() { return state.phase; },
  get paused() { return state.paused; },
  get score() { return { home: state.score.home, away: state.score.away }; },
  get controlled() {
    const p = state.controlled;
    if (!p) return null;
    return { x: p.x, y: p.y, hasBall: state.ball.owner === p };
  },
  get ball() { return { x: state.ball.x, y: state.ball.y, owner: state.ball.owner ? state.ball.owner.team : null }; },
  get clock() { return state.clock; },
  get stats() { return { ...state.stats }; },
  get players() {
    return state.players.map((p) => ({
      team: p.team, role: p.role, x: Math.round(p.x), y: Math.round(p.y),
      ctrl: state.controlled === p, press: Math.round(p.pressTime * 100) / 100,
    }));
  },
  get error() { return state.error; },
};

placeForKickoff('home');
requestAnimationFrame(frame);
