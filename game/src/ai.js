// Sunset Strikers — AI: teammates support, opponents press, keepers dive.
// Each computer player rethinks every BRAIN.thinkEvery seconds and then
// runs at a target point until the next decision. The ball carrier
// dribbles and shoots, the keeper guards the line and distributes after
// a save. Hooks let the main loop count shots/passes and play sounds.
import { PITCH, BRAIN, TEAMS, LINEUP } from './config.js';
import { strike, field } from './physics.js';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

// A player's home position from the formation. `pushing` slides the whole
// shape up the pitch when the team has the ball.
export function homeBase(p, pushing) {
  const b = field();
  const slot = LINEUP.find((s) => s.shirt === p.shirt) || LINEUP[0];
  const half = PITCH.w / 2;
  const shift = pushing ? half * 0.22 : 0;
  const x = p.team === 'home'
    ? b.left + slot.fx * half + shift
    : b.right - slot.fx * half - shift;
  return { x, y: b.top + slot.fy * PITCH.h };
}

function attackGoal(team) {
  const b = field();
  const y = b.top + PITCH.h / 2;
  return team === 'home' ? { x: b.right, y } : { x: b.left, y };
}

function defendGoal(team) {
  const b = field();
  const y = b.top + PITCH.h / 2;
  return team === 'home' ? { x: b.left, y } : { x: b.right, y };
}

// Steer toward a point; returns a move vector plus a sprint flag.
function guide(p, tx, ty, pace = 1, sprint = false) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) return { x: 0, y: 0, sprint: false };
  return { x: (dx / d) * pace, y: (dy / d) * pace, sprint };
}

export function think(p, ball, squad, dt, hooks = {}) {
  p.thinkWait -= dt;
  if (p.thinkWait > 0 && p.thinkCache) return p.thinkCache;
  p.thinkWait = BRAIN.thinkEvery;
  const mv = decide(p, ball, squad, hooks);
  p.thinkCache = mv;
  return mv;
}

function decide(p, ball, squad, hooks) {
  const b = field();
  const myGoal = defendGoal(p.team);
  const theirGoal = attackGoal(p.team);
  const haveIt = ball.carrier && ball.carrier.team === p.team;
  const chasing = ball.carrier && ball.carrier.team !== p.team;

  // Nearest opponent to a point: how hard someone standing there is pressed.
  const nearestFoe = (x, y) => {
    let best = null, nd = 1e9;
    for (const q of squad) {
      if (q.team === p.team) continue;
      const d = dist(x, y, q.x, q.y);
      if (d < nd) { nd = d; best = q; }
    }
    return { foe: best, d: nd };
  };

  // A keeper with the ball never dribbles upfield: feed the most open
  // defender, or clear long toward the far wing when nobody is open.
  if (ball.carrier === p && p.role === 'GK') {
    let best = null, bestScore = -1e9;
    for (const q of squad) {
      if (q.team !== p.team || q.role !== 'DF') continue;
      const open = nearestFoe(q.x, q.y).d;
      const score = Math.min(open, 200) - dist(p.x, p.y, q.x, q.y) * 0.2;
      if (score > bestScore) { bestScore = score; best = q; }
    }
    if (best) {
      strike(ball, p.x, p.y, best.x, best.y, 400, false);
    } else {
      const dir = TEAMS[p.team].dir;
      const wingY = ball.y < b.top + PITCH.h / 2 ? b.top + 60 : b.bottom - 60;
      strike(ball, p.x, p.y, p.x + dir * 420, wingY, 440, false);
    }
    p.hasBall = false;
    p.pickupWait = 0.5;
    ball.lastTouch = p;
    if (hooks.onPass) hooks.onPass(p.team);
    return { x: 0, y: 0, sprint: false };
  }

  if (p.role === 'GK') {
    // Guard the line: shade toward the ball's height but stay near the
    // middle, so a shot aimed at a corner beats them and a shot down the
    // middle does not. Come out only for a close loose ball or shooter.
    const gx = myGoal.x + (p.team === 'home' ? BRAIN.keeperOffLine : -BRAIN.keeperOffLine);
    const gy = myGoal.y + (ball.y - myGoal.y) * 0.32;
    const looseNear = dist(ball.x, ball.y, myGoal.x, myGoal.y) < 190;
    const shooterNear = ball.carrier && ball.carrier.team !== p.team
      && dist(ball.x, ball.y, myGoal.x, myGoal.y) < 150;
    if (looseNear && !ball.carrier) { p.aimX = ball.x; p.aimY = ball.y; }
    else if (shooterNear) { p.aimX = ball.x; p.aimY = ball.y; }
    else {
      p.aimX = gx;
      p.aimY = clamp(gy, b.mouthTop + 10, b.mouthBottom - 10);
    }
    return guide(p, p.aimX, p.aimY, looseNear ? 1.4 : 1);
  }

  if (ball.carrier === p) {
    // Dribble upfield; shoot inside range, with a cooldown between shots.
    const dGoal = dist(p.x, p.y, theirGoal.x, theirGoal.y);
    if (dGoal < BRAIN.shootWithin && p.shotWait <= 0) {
      p.shotWait = BRAIN.shootWait;
      const spread = (Math.random() - 0.5) * 46;
      strike(ball, p.x, p.y, theirGoal.x, theirGoal.y + spread, 620 * 0.92, true);
      p.hasBall = false;
      p.pickupWait = 0.5;
      if (hooks.onShot) hooks.onShot(p.team);
      return { x: 0, y: 0, sprint: false };
    }
    const press = nearestFoe(p.x, p.y);
    if (press.d < 42) {
      // Pressed: pass to the most open teammate upfield, not into the tackle.
      let best = null, bestScore = -1e9;
      for (const q of squad) {
        if (q.team !== p.team || q === p || q.role === 'GK') continue;
        const forward = (q.x - p.x) * TEAMS[p.team].dir;
        const open = nearestFoe(q.x, q.y).d;
        const score = forward * 1.2 + Math.min(open, 160) - dist(p.x, p.y, q.x, q.y) * 0.35;
        if (score > bestScore) { bestScore = score; best = q; }
      }
      if (best && bestScore > 40) {
        strike(ball, p.x, p.y, best.x, best.y, 400, false);
        p.hasBall = false;
        p.pickupWait = 0.5;
        ball.lastTouch = p;
        if (hooks.onPass) hooks.onPass(p.team);
        return { x: 0, y: 0, sprint: false };
      }
    }
    // Advance, veering away from the nearest opponent; sprint when clear.
    let tx = p.x + TEAMS[p.team].dir * 130;
    let ty = p.y + (p.y < b.top + PITCH.h / 2 ? 40 : -40) * 0.4;
    if (press.foe && press.d < 70) {
      tx = p.x + (p.x - press.foe.x) * 0.6;
      ty = p.y + (p.y - press.foe.y) * 0.6;
    }
    tx = clamp(tx, b.left + 20, b.right - 20);
    ty = clamp(ty, b.top + 20, b.bottom - 20);
    p.aimX = tx; p.aimY = ty;
    return guide(p, tx, ty, 1, press.d > 110 && p.stamina > 25);
  }

  if (haveIt) {
    // Support the carrier: spread out, one forward runs in behind.
    const spot = homeBase(p, true);
    const makingRun = p.role === 'FW' && p.shirt === 9;
    p.aimX = makingRun ? spot.x + TEAMS[p.team].dir * 90 : spot.x;
    p.aimY = spot.y;
    return guide(p, p.aimX, p.aimY, 0.85);
  }

  if (chasing) {
    // The two closest outfielders press the carrier; the rest hold shape.
    const mates = squad.filter((q) => q.team === p.team && q.role !== 'GK');
    const sorted = [...mates].sort((a, c) =>
      dist(a.x, a.y, ball.x, ball.y) - dist(c.x, c.y, ball.x, ball.y));
    if (sorted.indexOf(p) < 2) {
      p.aimX = ball.x; p.aimY = ball.y;
      return guide(p, ball.x, ball.y, 1.05);
    }
    const spot = homeBase(p, false);
    p.aimX = spot.x; p.aimY = spot.y;
    return guide(p, spot.x, spot.y, 0.8);
  }

  // Loose ball: the nearest outfielder of each side chases it.
  const mates = squad.filter((q) => q.team === p.team && q.role !== 'GK');
  const sorted = [...mates].sort((a, c) =>
    dist(a.x, a.y, ball.x, ball.y) - dist(c.x, c.y, ball.x, ball.y));
  if (sorted[0] === p) {
    p.aimX = ball.x; p.aimY = ball.y;
    return guide(p, ball.x, ball.y, 1);
  }
  const spot = homeBase(p, false);
  p.aimX = spot.x; p.aimY = spot.y;
  return guide(p, spot.x, spot.y, 0.8);
}
