// Sunset Strikers — physics: players, ball, tackles and goals.
// This module only moves numbers and reports events; nothing here draws.
// A "player" is a disc with velocity, facing, stamina and a handful of
// timers; the ball adds a height axis so lifted shots arc over the turf.
import { PITCH, MOVE, BALL, TEAMS } from './config.js';

export function newPlayer(team, slot, x, y) {
  return {
    team, role: slot.role, shirt: slot.shirt,
    x, y, vx: 0, vy: 0,
    fx: TEAMS[team].dir, fy: 0, // facing; starts toward the opponent's goal
    stamina: MOVE.stamina,
    hasBall: false,
    tackleWait: 0, thinkWait: 0, thinkCache: null,
    aimX: x, aimY: y, // where the AI is currently running to
    shotWait: 0, controlled: false,
    flash: 0, shield: 0, pickupWait: 0,
  };
}

export function newBall(x, y) {
  return { x, y, vx: 0, vy: 0, z: 0, vz: 0, carrier: null, lastTouch: null };
}

// The pitch in logical coordinates, with the two goal mouths marked.
export function field() {
  const m = PITCH.margin;
  return {
    left: m, right: m + PITCH.w,
    top: m, bottom: m + PITCH.h,
    mouthTop: m + PITCH.h / 2 - PITCH.goalHalf,
    mouthBottom: m + PITCH.h / 2 + PITCH.goalHalf,
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// Run one player for a frame: accelerate toward the input vector, cap at
// walk/sprint speed, coast with drag when no input, stay on the pitch.
export function runPlayer(p, mx, my, sprinting, dt) {
  const top = sprinting && p.stamina > 1 ? MOVE.sprint : MOVE.walk;
  if (sprinting && (mx !== 0 || my !== 0)) {
    p.stamina = Math.max(0, p.stamina - MOVE.drain * dt);
  } else {
    p.stamina = Math.min(MOVE.stamina, p.stamina + MOVE.regen * dt);
  }
  p.vx += mx * MOVE.accel * dt;
  p.vy += my * MOVE.accel * dt;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > top) { p.vx *= top / speed; p.vy *= top / speed; }
  if (mx === 0 && my === 0) {
    // Coast: keep MOVE.drag of the velocity every second, not every frame,
    // so the feel is the same at any frame rate.
    const f = Math.pow(MOVE.drag, dt);
    p.vx *= f; p.vy *= f;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (mx !== 0 || my !== 0) { p.fx = mx; p.fy = my; }
  const b = field();
  p.x = clamp(p.x, b.left + PITCH.playerR, b.right - PITCH.playerR);
  p.y = clamp(p.y, b.top + PITCH.playerR, b.bottom - PITCH.playerR);
  for (const k of ['tackleWait', 'shotWait', 'flash', 'pickupWait', 'shield']) {
    if (p[k] > 0) p[k] -= dt;
  }
}

// Players are soft discs: push any overlapping pair apart by half the overlap.
export function pushApart(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PITCH.playerR * 2 - 1;
      if (d > 0 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

// The carrier dribbles: the ball rides a short way ahead of them.
export function carry(ball, holder) {
  let fx = holder.fx, fy = holder.fy;
  if (fx === 0 && fy === 0) { fx = TEAMS[holder.team].dir; fy = 0; }
  const len = Math.hypot(fx, fy) || 1;
  ball.x = holder.x + (fx / len) * BALL.dribbleGap;
  ball.y = holder.y + (fy / len) * BALL.dribbleGap;
  ball.vx = holder.vx; ball.vy = holder.vy;
  ball.z = 0; ball.vz = 0;
}

// Strike the ball toward a target point. `loft` lifts it off the turf so
// it arcs and lands; a grounded pass rolls along the grass.
export function strike(ball, fromX, fromY, tx, ty, power, loft) {
  const dx = tx - fromX, dy = ty - fromY;
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * power;
  ball.vy = (dy / len) * power;
  ball.vz = loft ? power * 0.55 : 0;
  ball.carrier = null;
}

// Roll a loose ball: gravity for lifted shots, rolling resistance, then the
// walls — the ball bounces off every line except through a goal mouth.
export function rollBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 900 * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  const f = Math.pow(BALL.drag, dt);
  ball.vx *= f; ball.vy *= f;
  if (Math.hypot(ball.vx, ball.vy) < BALL.stopBelow) { ball.vx = 0; ball.vy = 0; }
  const b = field();
  const inMouth = ball.y > b.mouthTop && ball.y < b.mouthBottom;
  if (ball.y < b.top + PITCH.ballR) { ball.y = b.top + PITCH.ballR; ball.vy = Math.abs(ball.vy) * 0.7; }
  if (ball.y > b.bottom - PITCH.ballR) { ball.y = b.bottom - PITCH.ballR; ball.vy = -Math.abs(ball.vy) * 0.7; }
  if (ball.x < b.left + PITCH.ballR && !inMouth) { ball.x = b.left + PITCH.ballR; ball.vx = Math.abs(ball.vx) * 0.7; }
  if (ball.x > b.right - PITCH.ballR && !inMouth) { ball.x = b.right - PITCH.ballR; ball.vx = -Math.abs(ball.vx) * 0.7; }
}

// Returns 'home' | 'away' | null: which team just scored.
// A ball over the home line is an away goal, and vice versa.
export function goalCheck(ball) {
  const b = field();
  if (ball.y <= b.mouthTop || ball.y >= b.mouthBottom) return null;
  if (ball.x < b.left - PITCH.ballR) return 'away';
  if (ball.x > b.right + PITCH.ballR) return 'home';
  return null;
}

// A loose ball is collected by the nearest player inside the pickup radius.
// A kicker cannot catch their own kick back (pickupWait), and a ball still
// in the air is out of reach.
export function collect(ball, players) {
  if (ball.carrier || ball.z > 24) return null;
  let best = null, bestD = BALL.winRadius + 6;
  for (const p of players) {
    if (p.pickupWait > 0) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) {
    // A defender who has just tackled cannot instantly steal the loose ball.
    if (ball.lastTouch && ball.lastTouch.team !== best.team && best.tackleWait > 0) return null;
    ball.carrier = best;
    best.hasBall = true;
    ball.lastTouch = best;
    best.shield = 0.45; // first touch: a moment to settle before the press
  }
  return best;
}

// A defender closing on the carrier wins the ball, with a cooldown after.
// A carrier settling their first touch cannot be tackled yet.
export function tackle(carrier, players) {
  if (!carrier || carrier.shield > 0) return null;
  for (const p of players) {
    if (p.team === carrier.team || p.tackleWait > 0) continue;
    const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
    if (d < BALL.winRadius + 8) {
      p.tackleWait = BALL.tackleWait;
      carrier.tackleWait = BALL.tackleWait;
      carrier.hasBall = false;
      p.shield = 0.45;
      return p;
    }
  }
  return null;
}
