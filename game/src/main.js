// Sunset Strikers — main: game loop, state machine, shooting and passing.
// States: title -> kickoff -> play -> goal (celebration) -> kickoff ...
// -> fulltime. The loop never throws: a frame that fails is reported once
// and the game keeps running.
import { PITCH, MATCH, BALL, TEAMS, LINEUP } from './config.js';
import { Controls } from './input.js';
import { Sfx } from './audio.js';
import { Painter, VIEW_W, VIEW_H } from './render.js';
import { think, homeBase } from './ai.js';
import {
  newPlayer, newBall, field, runPlayer, pushApart,
  carry, strike, rollBall, goalCheck, collect, tackle,
} from './physics.js';

// Match length: ?t=N in the URL plays a friendly of N seconds.
const params = new URLSearchParams(location.search);
const MATCH_SECONDS = Math.max(10, Math.min(600, Number(params.get('t') || MATCH.seconds) || MATCH.seconds));

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

// Fit the canvas into the window without stretching: letterboxed, centred.
function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
  canvas.style.left = `${Math.floor((window.innerWidth - VIEW_W * scale) / 2)}px`;
  canvas.style.top = `${Math.floor((window.innerHeight - VIEW_H * scale) / 2)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const controls = new Controls(canvas);
const sfx = new Sfx();
const painter = new Painter(canvas);

// Build both teams from the formation, each on its own half.
function buildSquad() {
  const squad = [];
  for (const team of ['home', 'away']) {
    for (const slot of LINEUP) {
      const spot = homeBase({ team, shirt: slot.shirt, role: slot.role }, false);
      squad.push(newPlayer(team, slot, spot.x, spot.y));
    }
  }
  return squad;
}

const state = {
  phase: 'title', // title | kickoff | play | goal | fulltime
  players: buildSquad(),
  ball: newBall(VIEW_W / 2, VIEW_H / 2 + PITCH.margin),
  score: { home: 0, away: 0 },
  clock: MATCH_SECONDS,
  phaseT: 0,
  excite: 0,
  paused: false,
  charge: 0,
  lastScorer: null,
  controlledPlayer: null,
  stats: { shotsHome: 0, shotsAway: 0, passesHome: 0 },
  kickoffTeam: 'home',
  time: 0,
};

function giveControl(p) {
  for (const q of state.players) q.controlled = false;
  p.controlled = true;
  state.controlledPlayer = p;
}

// Line the teams up for a kick-off: the kicking team's No. 9 takes the
// ball at the centre spot, No. 7 beside them, everyone else in formation.
function kickoff(team) {
  const b = field();
  state.players = buildSquad();
  const taker = state.players.find((p) => p.team === team && p.role === 'FW' && p.shirt === 9);
  const mate = state.players.find((p) => p.team === team && p.role === 'FW' && p.shirt === 7);
  taker.x = b.left + PITCH.w / 2 - 14;
  taker.y = b.top + PITCH.h / 2;
  mate.x = b.left + PITCH.w / 2 + 40;
  mate.y = b.top + PITCH.h / 2 + 40;
  state.ball = newBall(b.left + PITCH.w / 2, b.top + PITCH.h / 2);
  state.ball.carrier = taker;
  state.ball.lastTouch = taker;
  taker.hasBall = true;
  taker.shield = 0.45;
  giveControl(team === 'home'
    ? taker
    : state.players.find((p) => p.team === 'home' && p.role === 'FW' && p.shirt === 9));
  state.phase = 'kickoff';
  state.phaseT = 0;
}

function startMatch() {
  state.score = { home: 0, away: 0 };
  state.clock = MATCH_SECONDS;
  state.stats = { shotsHome: 0, shotsAway: 0, passesHome: 0 };
  state.kickoffTeam = 'home';
  state.excite = 0;
  sfx.unlock();
  sfx.peep(1);
  kickoff('home');
}

function finishMatch() {
  state.phase = 'fulltime';
  state.phaseT = 0;
  sfx.peep(3);
  announce(`Full time. Ember FC ${state.score.home}, Azure FC ${state.score.away}.`);
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

// Debug guard (play-test only): report the first non-finite coordinate
// before it spreads, so a NaN can be traced to the player and frame that
// made it.
function checkFinite(tag) {
  if (window.__nanReported) return;
  const bad = [];
  for (const p of state.players) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.vx)
      || !Number.isFinite(p.vy) || !Number.isFinite(p.fx) || !Number.isFinite(p.fy)) {
      bad.push(`${p.team}${p.shirt}@${p.x},${p.y} v=${p.vx},${p.vy} f=${p.fx},${p.fy}`);
    }
  }
  if (!Number.isFinite(state.ball.x) || !Number.isFinite(state.ball.y)
    || !Number.isFinite(state.ball.vx) || !Number.isFinite(state.ball.vy)) {
    bad.push(`ball@${state.ball.x},${state.ball.y} v=${state.ball.vx},${state.ball.vy} carrier=${state.ball.carrier ? state.ball.carrier.team + ':' + state.ball.carrier.shirt : 'none'}`);
  }
  if (bad.length) {
    window.__nanReported = true;
    console.error(`NAN ${tag} phase=${state.phase} t=${state.time.toFixed(2)} :: ${bad.join(' | ')}`);
  }
}

// The controlled player shoots: hold Space to charge, release to fire.
// Aim with up/down held at release: top corner, bottom corner, or centre.
function fireShot(p) {
  const charge = Math.min(1, state.charge);
  state.charge = 0;
  const b = field();
  const aim = controls.held('up') ? -42 : controls.held('down') ? 42 : 0;
  const goalY = b.top + PITCH.h / 2 + aim + (Math.random() - 0.5) * 16;
  const goalX = p.team === 'home' ? b.right + 10 : b.left - 10;
  const power = BALL.shotTap + (BALL.shotFull - BALL.shotTap) * charge;
  strike(state.ball, p.x, p.y, goalX, goalY, power, true);
  p.hasBall = false;
  p.pickupWait = 0.5; // let the shot travel: the shooter cannot catch it back
  p.flash = 0.15;
  sfx.thump(0.4 + charge * 0.6);
  if (p.team === 'home') state.stats.shotsHome++;
  else state.stats.shotsAway++;
  painter.shake = 3;
}

// Pass to the teammate best aligned with where the player is moving/aiming.
function makePass(p) {
  const mv = controls.stick();
  const moving = mv.x !== 0 || mv.y !== 0;
  const facing = p.fx !== 0 || p.fy !== 0;
  const ax = moving ? mv.x : (facing ? p.fx : TEAMS[p.team].dir);
  const ay = moving ? mv.y : (facing ? p.fy : 0);
  let best = null, bestScore = -1;
  for (const q of state.players) {
    if (q.team !== p.team || q === p) continue;
    const dx = q.x - p.x, dy = q.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 30 || d > 420) continue;
    const align = (dx * ax + dy * ay) / (d * (Math.hypot(ax, ay) || 1));
    const score = align * 2 - d / 420;
    if (score > bestScore) { bestScore = score; best = q; }
  }
  if (!best || bestScore < -0.4) return false;
  strike(state.ball, p.x, p.y, best.x, best.y, BALL.passSpeed, false);
  p.hasBall = false;
  p.pickupWait = 0.5;
  sfx.tap();
  if (p.team === 'home') state.stats.passesHome++;
  // The receiver picks the ball up on arrival; until then it is loose.
  state.ball.lastTouch = p;
  return true;
}

// Hand control to the home outfielder nearest the ball (not the keeper,
// not the player you already control).
function cycleControl() {
  const ball = state.ball;
  const mates = state.players.filter((p) => p.team === 'home' && p.role !== 'GK');
  let best = mates[0], bestD = 1e9;
  for (const p of mates) {
    if (p === state.controlledPlayer) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  giveControl(best);
  sfx.tap();
}

function step(dt) {
  state.time += dt;
  state.excite = Math.max(0, state.excite - dt * 0.25);
  controls.tickShoot(dt);
  checkFinite('frame-start');

  if (controls.hit('mute')) sfx.muted = !sfx.muted;

  if (state.phase === 'title') {
    if (controls.hit('confirm') || controls.pointer.clicked) {
      sfx.unlock();
      startMatch();
    }
    controls.clearEdges();
    return;
  }

  if (state.phase === 'fulltime') {
    if (controls.hit('restart') || controls.pointer.clicked || controls.hit('confirm')) startMatch();
    controls.clearEdges();
    return;
  }

  if (controls.hit('pause')) state.paused = !state.paused;
  if (state.paused) { controls.clearEdges(); return; }

  state.phaseT += dt;

  if (state.phase === 'kickoff') {
    if (state.phaseT >= MATCH.kickoffWait) { state.phase = 'play'; state.phaseT = 0; }
    controls.clearEdges();
    return;
  }

  if (state.phase === 'goal') {
    if (state.phaseT >= MATCH.goalBanner) kickoff(state.lastScorer === 'home' ? 'away' : 'home');
    controls.clearEdges();
    return;
  }

  // --- play ---
  state.clock -= dt;
  if (state.clock <= 0) { state.clock = 0; finishMatch(); controls.clearEdges(); return; }

  const ball = state.ball;
  const me = state.controlledPlayer;

  // Your player: move, sprint, charge a shot, pass, switch, click a mate.
  const mv = controls.stick();
  runPlayer(me, mv.x, mv.y, controls.held('sprint'), dt);
  if (me.hasBall) {
    if (controls.held('shoot')) state.charge = Math.min(1, state.charge + dt / 0.9);
    if (controls.letGo('shoot') && state.charge > 0.03) fireShot(me);
    if (controls.hit('pass')) makePass(me);
  } else {
    state.charge = 0; // lost the ball mid-charge: the shot is gone
  }
  if (controls.hit('switch')) cycleControl();
  if (controls.pointer.clicked) {
    let best = null, bestD = 34;
    for (const p of state.players) {
      if (p.team !== 'home') continue;
      const d = Math.hypot(p.x - controls.pointer.clickX, p.y - controls.pointer.clickY);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best) giveControl(best);
  }

  // Everyone else runs their AI.
  const hooks = {
    onShot: (team) => {
      if (team === 'home') state.stats.shotsHome++;
      else state.stats.shotsAway++;
      sfx.thump(0.7);
      painter.shake = 2;
    },
    onPass: (team) => {
      if (team === 'home') state.stats.passesHome++;
      sfx.tap();
    },
  };
  for (const p of state.players) {
    if (p === me) continue;
    const m = think(p, ball, state.players, dt, hooks);
    runPlayer(p, m.x, m.y, !!m.sprint, dt);
  }
  pushApart(state.players);

  // Ball: carried, loose, or scored.
  if (ball.carrier) {
    carry(ball, ball.carrier);
    const thief = tackle(ball.carrier, state.players);
    if (thief) {
      ball.carrier = thief;
      thief.hasBall = true;
      ball.lastTouch = thief;
      if (thief.team === 'home') giveControl(thief);
      sfx.thump(0.3);
    }
  } else {
    rollBall(ball, dt);
    const scored = goalCheck(ball);
    if (scored) {
      state.score[scored]++;
      state.lastScorer = scored;
      state.phase = 'goal';
      state.phaseT = 0;
      state.excite = 1;
      painter.shake = 8;
      sfx.roar();
      sfx.peep(1);
      announce(`Goal! ${scored === 'home' ? 'Ember FC' : 'Azure FC'} scores. ${state.score.home} - ${state.score.away}.`);
      controls.clearEdges();
      return;
    }
    const catcher = collect(ball, state.players);
    if (catcher && catcher.team === 'home') giveControl(catcher);
  }

  // Auto-switch: while defending, control the home player nearest the ball.
  if (!ball.carrier || ball.carrier.team !== 'home') {
    if (me.hasBall === false && ball.carrier !== me) {
      const mates = state.players.filter((p) => p.team === 'home' && p.role !== 'GK');
      let best = mates[0], bestD = 1e9;
      for (const p of mates) {
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (best !== me && Math.hypot(me.x - ball.x, me.y - ball.y) > 120) giveControl(best);
    }
  }

  controls.clearEdges();
}

let last = performance.now();
function frame(now) {
  try {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
    painter.paint(state, state.time);
  } catch (err) {
    // Never die on a frame: report once, keep the loop alive.
    if (!window.__gameError) {
      window.__gameError = String(err && err.message ? err.message : err);
      console.error(err);
    }
  }
  requestAnimationFrame(frame);
}

// Read-only debug handle for play-testing: scores, clock, ball and phase.
window.__game = {
  get state() { return state.phase; },
  get score() { return { ...state.score }; },
  get clock() { return state.clock; },
  get ball() { return { x: state.ball.x, y: state.ball.y, vx: state.ball.vx, vy: state.ball.vy, carrier: state.ball.carrier ? state.ball.carrier.team + ':' + state.ball.carrier.shirt : null }; },
  get controlled() { return state.controlledPlayer ? { shirt: state.controlledPlayer.shirt, x: state.controlledPlayer.x, y: state.controlledPlayer.y, hasBall: state.controlledPlayer.hasBall } : null; },
  get players() { return state.players.map((p) => ({ team: p.team, shirt: p.shirt, role: p.role, x: Math.round(p.x), y: Math.round(p.y) })); },
  get stats() { return { ...state.stats }; },
  get error() { return window.__gameError || null; },
};

kickoff('home'); // park the teams for the title screen backdrop
state.phase = 'title';
requestAnimationFrame(frame);
