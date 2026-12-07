// Ball and player movement for Sunset Strikers: integration, friction,
// collisions, bounces off the pitch walls, and goal-line detection.
// Nothing here knows about teams or tactics; it only moves circles.
import { CONFIG } from './config.js';

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function createBall(x, y) {
  return { x, y, z: 0, vx: 0, vy: 0, vz: 0, radius: CONFIG.ball.radius, owner: null, lastKicker: null, immuneUntil: 0, lockoutUntil: 0 };
}

export function createPlayer(team, role, number, x, y) {
  return {
    team, role, number, x, y, vx: 0, vy: 0,
    radius: CONFIG.player.radius,
    stamina: CONFIG.player.staminaMax,
    pressTime: 0, // continuous contact with the carrier, for steals
    homeX: x, homeY: y, // formation spot, refreshed by the AI each frame
    targetX: x, targetY: y, // where the AI wants this player to run
    speed: CONFIG.player.baseSpeed,
  };
}

// Move the ball one step. Returns 'home' when Ember scores, 'away' when
// Azure scores, or null. The ball bounces off the touchlines and off the
// goal line outside the mouth; inside the mouth it crosses and scores.
export function stepBall(ball, dt) {
  const { pitch, goal } = CONFIG;
  const left = pitch.x;
  const right = pitch.x + pitch.width;
  const top = pitch.y;
  const bottom = pitch.y + pitch.height;
  const midY = pitch.y + pitch.height / 2;
  const halfMouth = goal.mouth / 2;

  const damping = ball.z > 0 ? CONFIG.ball.airFriction : CONFIG.ball.groundFriction;
  const decay = Math.exp(-damping * dt);
  ball.vx *= decay;
  ball.vy *= decay;
  if (Math.hypot(ball.vx, ball.vy) < CONFIG.ball.stopSpeed) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Height: a lofted ball rises, gravity pulls it back, it bounces softly once.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= CONFIG.ball.gravity * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -140) ball.vz = -ball.vz * 0.35;
      else ball.vz = 0;
    }
  }

  // Touchlines (top and bottom) always bounce.
  if (ball.y - ball.radius < top) {
    ball.y = top + ball.radius;
    ball.vy = Math.abs(ball.vy) * 0.7;
  } else if (ball.y + ball.radius > bottom) {
    ball.y = bottom - ball.radius;
    ball.vy = -Math.abs(ball.vy) * 0.7;
  }

  // Goal lines: inside the mouth a crossing is a goal; outside it bounces.
  const inMouth = Math.abs(ball.y - midY) < halfMouth - ball.radius * 0.4;
  if (ball.x - ball.radius < left) {
    if (inMouth && ball.vx < 0) return 'away';
    ball.x = left + ball.radius;
    ball.vx = Math.abs(ball.vx) * 0.7;
  } else if (ball.x + ball.radius > right) {
    if (inMouth && ball.vx > 0) return 'home';
    ball.x = right - ball.radius;
    ball.vx = -Math.abs(ball.vx) * 0.7;
  }
  return null;
}

// Accelerate a player toward (ax, ay) — a unit vector — up to maxSpeed,
// then apply drag so a player who stops steering slows to a halt.
export function stepPlayer(player, ax, ay, dt, maxSpeed) {
  const accel = CONFIG.player.accel;
  if (ax !== 0 || ay !== 0) {
    player.vx += ax * accel * dt;
    player.vy += ay * accel * dt;
  }
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > maxSpeed) {
    player.vx = (player.vx / speed) * maxSpeed;
    player.vy = (player.vy / speed) * maxSpeed;
  }
  const drag = Math.exp(-4.5 * dt);
  player.vx *= drag;
  player.vy *= drag;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const { pitch } = CONFIG;
  player.x = clamp(player.x, pitch.x + player.radius, pitch.x + pitch.width - player.radius);
  player.y = clamp(player.y, pitch.y + player.radius, pitch.y + pitch.height - player.radius);
}

// Push overlapping players apart so they cannot stand inside each other.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = a.radius + b.radius - 1;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// Steer a player toward a point. Returns the unit steering vector.
export function steerToward(player, tx, ty) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return { x: 0, y: 0 };
  return { x: dx / d, y: dy / d };
}
