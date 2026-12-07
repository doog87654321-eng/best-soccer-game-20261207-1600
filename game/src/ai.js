// Team brains for Sunset Strikers: where each player runs when nobody is
// steering them, who presses the carrier, how the keeper guards his line,
// and which teammate a pass should find.
import { CONFIG, FORMATION } from './config.js';
import { clamp, distance, steerToward, stepPlayer } from './physics.js';

const { pitch } = CONFIG;

function attackDirection(team) {
  return team === 'home' ? 1 : -1;
}

function ownGoalX(team) {
  return team === 'home' ? pitch.x : pitch.x + pitch.width;
}

function opponentGoalX(team) {
  return team === 'home' ? pitch.x + pitch.width : pitch.x;
}

// A player's formation spot, dragged toward the ball so the team shifts
// as a unit instead of standing on painted dots.
export function formationSpot(player, ball) {
  const spots = FORMATION[player.role];
  const index = player.role === 'GK' ? 0 : player.number % 2 === 0 ? 1 : 0;
  const spot = spots[Math.min(index, spots.length - 1)];
  let fx = spot[0];
  let fy = spot[1];
  if (player.team === 'away') fx = 1 - fx;
  const ballFx = (ball.x - pitch.x) / pitch.width;
  const ballFy = (ball.y - pitch.y) / pitch.height;
  const pullX = player.role === 'GK' ? 0.08 : 0.3;
  const pullY = player.role === 'GK' ? 0.12 : 0.35;
  const x = pitch.x + clamp(fx + (ballFx - 0.5) * pullX, 0.04, 0.96) * pitch.width;
  const y = pitch.y + clamp(fy + (ballFy - fy) * pullY, 0.06, 0.94) * pitch.height;
  return { x, y };
}

// How good a teammate is as a pass target: forward progress toward the
// opponent's goal counts most, then openness, then a short distance.
export function choosePassTarget(state, passer) {
  const dir = attackDirection(passer.team);
  const mates = state.players.filter((p) => p.team === passer.team && p !== passer);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const forward = (mate.x - passer.x) * dir;
    const dist = distance(passer.x, passer.y, mate.x, mate.y);
    if (dist < 30) continue;
    let nearestFoe = Infinity;
    for (const foe of state.players) {
      if (foe.team === passer.team) continue;
      nearestFoe = Math.min(nearestFoe, distance(mate.x, mate.y, foe.x, foe.y));
    }
    const openness = Math.min(nearestFoe, 220);
    const score = forward * CONFIG.passing.forwardWeight
      - dist * CONFIG.passing.distanceWeight
      + openness * CONFIG.passing.opennessWeight;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// The keeper's place on his line: between the posts, tracking the ball's
// height across the pitch, a step off the line.
function keeperSpot(player, ball) {
  const midY = pitch.y + pitch.height / 2;
  const goalX = ownGoalX(player.team);
  const dir = player.team === 'home' ? 1 : -1;
  const y = clamp(midY + (ball.y - midY) * 0.55, midY - CONFIG.goal.mouth / 2 + 12, midY + CONFIG.goal.mouth / 2 - 12);
  return { x: goalX + dir * 24, y };
}

// One AI-controlled player: chase a loose ball, press the carrier, hold a
// run, or guard the goal, then move.
function updateAiPlayer(player, state, dt, now) {
  const ball = state.ball;
  const isControlled = state.controlled === player;
  if (isControlled) return;
  const dir = attackDirection(player.team);
  const myTeamHasBall = ball.owner && ball.owner.team === player.team;
  const ballLoose = !ball.owner;
  let tx;
  let ty;
  let speed = player.speed;

  if (player.role === 'GK') {
    const goalX = ownGoalX(player.team);
    const midY = pitch.y + pitch.height / 2;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const towardOwnGoal = player.team === 'home' ? ball.vx < 0 : ball.vx > 0;
    const shotIncoming = !ball.owner && ballSpeed > 350 && towardOwnGoal
      && Math.abs(ball.x - goalX) < 320;
    const looseNearGoal = ballLoose
      && Math.abs(ball.x - ownGoalX(player.team)) < CONFIG.player.gkRushDistance
      && ball.z < CONFIG.ball.claimMaxHeight;
    const carrierThreat = ball.owner && ball.owner.team !== player.team
      && Math.abs(ball.owner.x - goalX) < 130;
    if (carrierThreat) {
      // The carrier is on top of him: charge out and make the tackle
      // himself instead of waiting on his line to be walked past.
      tx = ball.owner.x;
      ty = ball.owner.y;
      speed = CONFIG.player.gkSpeed;
    } else if (shotIncoming) {
      // Cut across to where the shot will cross the line. A ball still
      // rising over his head beats him; a low one he can smother.
      const t = (goalX - ball.x) / ball.vx;
      const crossY = clamp(ball.y + ball.vy * t, midY - CONFIG.goal.mouth / 2 + 10, midY + CONFIG.goal.mouth / 2 - 10);
      tx = goalX + (player.team === 'home' ? 24 : -24);
      ty = crossY;
      speed = CONFIG.player.gkSpeed;
    } else if (looseNearGoal) {
      // Come off the line and smother the loose ball.
      const rush = Math.min(CONFIG.player.gkRushLimit, Math.abs(ball.x - ownGoalX(player.team)));
      tx = ownGoalX(player.team) + (player.team === 'home' ? rush : -rush);
      ty = ball.y;
      speed = CONFIG.player.gkSpeed;
    } else {
      const spot = keeperSpot(player, ball);
      tx = spot.x;
      ty = spot.y;
    }
  } else if (ballLoose) {
    // Nearest outfielder to a loose ball goes and gets it. The controlled
    // player is the human's job, so the AI never counts on them to chase.
    const mates = state.players.filter((p) => p.team === player.team && p.role !== 'GK' && p !== state.controlled);
    let nearest = mates[0];
    for (const mate of mates) {
      if (distance(mate.x, mate.y, ball.x, ball.y) < distance(nearest.x, nearest.y, ball.x, ball.y)) nearest = mate;
    }
    if (nearest === player && ball.z < CONFIG.ball.claimMaxHeight) {
      tx = ball.x;
      ty = ball.y;
      speed = player.speed * 1.08;
    } else {
      const spot = formationSpot(player, ball);
      tx = spot.x;
      ty = spot.y;
    }
  } else if (!myTeamHasBall) {
    // Defending: the closest outfielders press the carrier in a pair,
    // everyone else drops into a covering spot. The controlled player is
    // the human's job and never takes a pressing slot.
    const carrier = ball.owner;
    const pressers = state.players
      .filter((p) => p.team === player.team && p.role !== 'GK' && p !== state.controlled)
      .sort((a, b) => distance(a.x, a.y, carrier.x, carrier.y) - distance(b.x, b.y, carrier.x, carrier.y))
      .slice(0, CONFIG.player.aiPressers);
    if (pressers.includes(player)) {
      // Press the carrier himself: the first presser closes straight in,
      // the second shades a step to the side so the carrier is forced wide.
      // Both targets sit inside tackle range, so a parked presser still wins the ball.
      const goalX = ownGoalX(player.team);
      const pressX = carrier.x + (goalX - carrier.x) * 0.02;
      tx = pressX;
      ty = carrier.y + (player === pressers[1] ? 14 : -4);
      speed = player.speed * CONFIG.player.presserSpeed;
    } else {
      const spot = formationSpot(player, ball);
      tx = spot.x;
      ty = spot.y;
    }
  } else {
    // Attacking: make runs ahead of the ball, stay open for the pass.
    // The carrier himself dribbles straight at the goal.
    if (ball.owner === player) {
      const goalX = opponentGoalX(player.team);
      const midY = pitch.y + pitch.height / 2;
      tx = goalX;
      ty = clamp(ball.y + (midY - ball.y) * 0.2, midY - 60, midY + 60);
      speed = player.speed * CONFIG.player.dribbleFactor;
      // Closed down by a defender, the carrier hurries and slows.
      let nearestFoe = Infinity;
      for (const foe of state.players) {
        if (foe.team === player.team) continue;
        nearestFoe = Math.min(nearestFoe, distance(player.x, player.y, foe.x, foe.y));
      }
      if (nearestFoe < 60) speed *= 0.75;
      player.targetX = tx;
      player.targetY = ty;
      const steer = steerToward(player, tx, ty);
      stepPlayer(player, steer.x, steer.y, dt, speed);
      return;
    }
    const spot = formationSpot(player, ball);
    const runAhead = player.role === 'FW' ? 90 * dir : 30 * dir;
    tx = clamp(spot.x + runAhead, pitch.x + 20, pitch.x + pitch.width - 20);
    ty = spot.y;
  }

  player.targetX = tx;
  player.targetY = ty;
  const steer = steerToward(player, tx, ty);
  stepPlayer(player, steer.x, steer.y, dt, speed);
}

// The keeper just won the ball: give him a beat, then roll it out to a defender.
export function keeperDistribute(state, now) {
  const ball = state.ball;
  const keeper = ball.owner;
  if (!keeper || keeper.role !== 'GK') return;
  if (now - state.keeperWonAt < 0.7) return;
  const defenders = state.players.filter((p) => p.team === keeper.team && p.role === 'DF');
  const target = defenders[0] || state.players.find((p) => p.team === keeper.team && p !== keeper);
  if (!target) return;
  kickBallTo(state, keeper, target.x, target.y, CONFIG.passing.speed * 0.8, now);
  state.stats[keeper.team === 'home' ? 'homePasses' : 'awayPasses'] += 1;
}

// Send the ball from `from` toward a point: it leaves the foot, flies free,
// and the kicker may not claim it again until the lockout expires.
export function kickBallTo(state, from, tx, ty, speed, now) {
  const ball = state.ball;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.lastKicker = from;
  ball.lockoutUntil = now + CONFIG.player.passLockout;
}

// Run every AI player for one frame.
export function updateAi(state, dt, now) {
  for (const player of state.players) updateAiPlayer(player, state, dt, now);
  if (state.ball.owner && state.ball.owner.role === 'GK') keeperDistribute(state, now);
}
