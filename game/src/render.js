// All drawing for Sunset Strikers: the sunset sky, the stands and crowd,
// the marked pitch, the players and the ball, the scoreboard, and the
// title, goal, pause and full-time screens.
import { CONFIG } from './config.js';

const { canvas, pitch, goal, colors } = CONFIG;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

function drawSky(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, colors.skyTop);
  grad.addColorStop(0.55, colors.skyMid);
  grad.addColorStop(0.85, colors.skyLow);
  grad.addColorStop(1, colors.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, 128);
  // Low sun, half-sunk behind the stands.
  const sun = ctx.createRadialGradient(1010, 96, 4, 1010, 96, 74);
  sun.addColorStop(0, colors.sun);
  sun.addColorStop(0.5, 'rgba(255, 190, 110, 0.55)');
  sun.addColorStop(1, 'rgba(255, 190, 110, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(920, 10, 180, 118);
  ctx.fillStyle = colors.sun;
  ctx.beginPath();
  ctx.arc(1010, 96, 30, 0, Math.PI * 2);
  ctx.fill();
  // A few drifting clouds.
  ctx.fillStyle = 'rgba(255, 205, 170, 0.28)';
  for (const cloud of state.clouds) {
    ctx.beginPath();
    ctx.ellipse(cloud.x, cloud.y, 46, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(cloud.x + 30, cloud.y + 4, 30, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStands(ctx, state) {
  const top = CONFIG.stands.top;
  const bottom = CONFIG.stands.bottom;
  const side = CONFIG.stands.side.width;
  ctx.fillStyle = colors.stand;
  ctx.fillRect(pitch.x - side, top.y, pitch.width + side * 2, top.height);
  ctx.fillRect(pitch.x - side, bottom.y, pitch.width + side * 2, bottom.height);
  ctx.fillRect(pitch.x - side, pitch.y, side, pitch.height);
  ctx.fillRect(pitch.x + pitch.width, pitch.y, side, pitch.height);
  ctx.fillStyle = colors.standRoof;
  ctx.fillRect(pitch.x - side, top.y - 5, pitch.width + side * 2, 5);
  // The crowd: dots that bounce when a goal goes in.
  const excite = Math.max(0, state.crowdExcite);
  for (const dot of state.crowd) {
    const jump = excite > 0 ? Math.abs(Math.sin(dot.phase + state.time * 9)) * 7 * excite : 0;
    ctx.fillStyle = dot.color;
    ctx.fillRect(dot.x, dot.y - jump, 3, 3);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(pitch.x - side, bottom.y + bottom.height - 4, pitch.width + side * 2, 4);
}

function drawPitch(ctx) {
  // Mown stripes.
  const stripes = 10;
  const stripeW = pitch.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colors.grassA : colors.grassB;
    ctx.fillRect(pitch.x + i * stripeW, pitch.y, stripeW + 1, pitch.height);
  }
  // Apron below the bottom stand.
  ctx.fillStyle = colors.apron;
  ctx.fillRect(0, 672, canvas.width, 48);

  ctx.strokeStyle = colors.line;
  ctx.fillStyle = colors.line;
  ctx.lineWidth = 3;
  ctx.strokeRect(pitch.x, pitch.y, pitch.width, pitch.height);
  // Halfway line and centre circle.
  const midX = pitch.x + pitch.width / 2;
  const midY = pitch.y + pitch.height / 2;
  ctx.beginPath();
  ctx.moveTo(midX, pitch.y);
  ctx.lineTo(midX, pitch.y + pitch.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(midX, midY, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(midX, midY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes, spots and arcs, both ends.
  for (const side of [-1, 1]) {
    const boxX = side < 0 ? pitch.x : pitch.x + pitch.width - 150;
    ctx.strokeRect(boxX, midY - 105, 150, 210);
    const sixX = side < 0 ? pitch.x : pitch.x + pitch.width - 58;
    ctx.strokeRect(sixX, midY - 58, 58, 116);
    const spotX = side < 0 ? pitch.x + 105 : pitch.x + pitch.width - 105;
    ctx.beginPath();
    ctx.arc(spotX, midY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(spotX, midY, 46, side < 0 ? -0.9 : Math.PI - 0.9, side < 0 ? 0.9 : Math.PI + 0.9);
    ctx.stroke();
  }
  // Corner flags.
  ctx.lineWidth = 2;
  for (const cx of [pitch.x, pitch.x + pitch.width]) {
    for (const cy of [pitch.y, pitch.y + pitch.height]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy + (cy === pitch.y ? -16 : 16));
      ctx.stroke();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(cx, cy + (cy === pitch.y ? -16 : 16));
      ctx.lineTo(cx + 12, cy + (cy === pitch.y ? -12 : 12));
      ctx.lineTo(cx, cy + (cy === pitch.y ? -8 : 8));
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawGoals(ctx) {
  const midY = pitch.y + pitch.height / 2;
  const half = goal.mouth / 2;
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? pitch.x - goal.depth : pitch.x + pitch.width;
    const x1 = side < 0 ? pitch.x : pitch.x + pitch.width + goal.depth;
    // Net, drawn as a loose mesh.
    ctx.fillStyle = 'rgba(244, 248, 240, 0.16)';
    ctx.fillRect(Math.min(x0, x1), midY - half, goal.depth, goal.mouth);
    ctx.strokeStyle = 'rgba(244, 248, 240, 0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.min(x0, x1) + (goal.depth / 5) * i, midY - half);
      ctx.lineTo(Math.min(x0, x1) + (goal.depth / 5) * i, midY + half);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.min(x0, x1), midY - half + (goal.mouth / 8) * i);
      ctx.lineTo(Math.max(x0, x1), midY - half + (goal.mouth / 8) * i);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x0, midY - half);
    ctx.lineTo(x1, midY - half);
    ctx.lineTo(x1, midY + half);
    ctx.lineTo(x0, midY + half);
    ctx.stroke();
  }
}

function drawPlayers(ctx, state) {
  const ordered = [...state.players].sort((a, b) => a.y - b.y);
  for (const player of ordered) {
    const team = CONFIG.teams[player.team];
    // Shadow on the grass.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(player.x + 3, player.y + 8, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled player: a bright ring and a marker above.
    if (state.controlled === player && state.phase === 'play') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - player.radius - 14);
      ctx.lineTo(player.x - 6, player.y - player.radius - 22);
      ctx.lineTo(player.x + 6, player.y - player.radius - 22);
      ctx.closePath();
      ctx.fill();
    }
    // Shirt.
    ctx.fillStyle = team.main;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Facing tick: which way the player is looking.
    const fx = player.x + Math.cos(player.face) * (player.radius + 4);
    const fy = player.y + Math.sin(player.face) * (player.radius + 4);
    ctx.strokeStyle = team.light;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x + Math.cos(player.face) * (player.radius - 2), player.y + Math.sin(player.face) * (player.radius - 2));
    ctx.lineTo(fx, fy);
    ctx.stroke();
    // Number.
    ctx.fillStyle = team.text;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + 0.5);
    // Stamina bar under the controlled player.
    if (state.controlled === player && state.phase === 'play') {
      const w = 34;
      const frac = player.stamina / CONFIG.player.staminaMax;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(player.x - w / 2, player.y + player.radius + 6, w, 5);
      ctx.fillStyle = frac > 0.35 ? '#7be495' : '#ffcf5c';
      ctx.fillRect(player.x - w / 2, player.y + player.radius + 6, w * frac, 5);
    }
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  const groundY = ball.y;
  const lift = ball.z;
  // Shadow stays on the grass while the ball rises.
  const shadowScale = Math.max(0.45, 1 - lift / 260);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, groundY + 5, 8 * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball grows as it climbs, so a shot reads as rising.
  const drawY = groundY - lift;
  const r = ball.radius * (1 + lift / 220);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, drawY, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x, drawY, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x - r * 0.55, drawY - r * 0.4, r * 0.16, 0, Math.PI * 2);
  ctx.arc(ball.x + r * 0.55, drawY + r * 0.35, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard(ctx, state) {
  const home = CONFIG.teams.home;
  const away = CONFIG.teams.away;
  const w = 430;
  const h = 62;
  const x = (canvas.width - w) / 2;
  const y = 22;
  ctx.fillStyle = colors.board;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = colors.boardEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillStyle = home.light;
  ctx.fillText(home.short, x + 82, y + 22);
  ctx.fillStyle = away.light;
  ctx.fillText(away.short, x + w - 82, y + 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${state.score.home}  -  ${state.score.away}`, x + w / 2, y + 24);
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(formatClock(state.clock), x + w / 2, y + 50);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('SUNSET STRIKERS', x + w / 2, y + h + 15);
}

function drawShotMeter(ctx, state) {
  if (state.phase !== 'play' || state.shotCharge <= 0) return;
  const player = state.controlled;
  if (!player) return;
  const w = 54;
  const frac = state.shotCharge;
  const x = player.x - w / 2;
  const y = player.y - player.radius - 32;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  roundRect(ctx, x - 2, y - 2, w + 4, 10, 4);
  ctx.fill();
  ctx.fillStyle = frac > 0.66 ? '#ff5a2a' : frac > 0.33 ? '#ffcf5c' : '#7be495';
  ctx.fillRect(x, y, w * frac, 6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHOT', player.x, y - 8);
}

function drawGoalBanner(ctx, state) {
  if (state.phase !== 'goal') return;
  const pop = Math.min(1, (CONFIG.match.goalCelebration - state.phaseTime) * 4 + 0.4);
  const scale = 0.7 + 0.3 * Math.min(1, pop);
  ctx.save();
  ctx.translate(canvas.width / 2, 300);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, state.phaseTime * 4);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(20, 8, 30, 0.85)';
  ctx.strokeText('GOAL!', 0, 0);
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('GOAL!', 0, 0);
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${state.lastScorerName} find the net`, 0, 62);
  ctx.restore();
}

function drawHint(ctx, state) {
  if (state.phase !== 'play') return;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('WASD move  ·  Space shoot (hold to charge, aim with up / down)  ·  X pass  ·  Shift sprint  ·  Tab switch player  ·  P pause', canvas.width / 2, 700);
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(18, 8, 34, 0.55)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('A FIVE-A-SIDE DERBY AT DUSK', canvas.width / 2, 168);
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(20, 8, 30, 0.9)';
  ctx.strokeText('SUNSET STRIKERS', canvas.width / 2, 250);
  const grad = ctx.createLinearGradient(0, 200, 0, 300);
  grad.addColorStop(0, '#ffe9b0');
  grad.addColorStop(1, '#ff7e47');
  ctx.fillStyle = grad;
  ctx.fillText('SUNSET STRIKERS', canvas.width / 2, 250);
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillStyle = '#ffb199';
  ctx.fillText('Ember FC', canvas.width / 2 - 190, 330);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('vs', canvas.width / 2, 330);
  ctx.fillStyle = '#a8c8f5';
  ctx.fillText('Azure FC', canvas.width / 2 + 190, 330);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Two minutes. Five a side. One sunset. Outscore Azure before the whistle.', canvas.width / 2, 392);
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23e';
  const blink = 0.65 + 0.35 * Math.sin(state.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillText('Press Enter or click to kick off', canvas.width / 2, 452);
  ctx.globalAlpha = 1;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('WASD / arrows — move     Space — shoot (hold to charge)     X — pass     Shift — sprint', canvas.width / 2, 512);
  ctx.fillText('Tab / click a teammate — switch player     P — pause     R — restart', canvas.width / 2, 540);
}

function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(18, 8, 34, 0.62)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const w = 560;
  const h = 380;
  const x = (canvas.width - w) / 2;
  const y = (canvas.height - h) / 2;
  ctx.fillStyle = colors.board;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = colors.boardEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('FULL TIME', canvas.width / 2, y + 42);
  const home = CONFIG.teams.home;
  const away = CONFIG.teams.away;
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${state.score.home}  -  ${state.score.away}`, canvas.width / 2, y + 102);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = home.light;
  ctx.fillText(home.name, canvas.width / 2 - 150, y + 102);
  ctx.fillStyle = away.light;
  ctx.fillText(away.name, canvas.width / 2 + 150, y + 102);
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23e';
  const verdict = state.score.home > state.score.away
    ? 'Ember FC take the derby as the sun goes down!'
    : state.score.home < state.score.away
      ? 'Azure FC steal it at sunset.'
      : 'Honours even under the evening sky.';
  ctx.fillText(verdict, canvas.width / 2, y + 158);
  // Match stats.
  const rows = [
    ['Shots', state.stats.homeShots, state.stats.awayShots],
    ['Passes', state.stats.homePasses, state.stats.awayPasses],
    ['Tackles', state.stats.homeTackles, state.stats.awayTackles],
  ];
  ctx.font = '19px system-ui, sans-serif';
  let rowY = y + 212;
  for (const [label, hv, av] of rows) {
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(hv), canvas.width / 2 - 150, rowY);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(label, canvas.width / 2, rowY);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(av), canvas.width / 2 + 150, rowY);
    rowY += 34;
  }
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px system-ui, sans-serif';
  const blink = 0.65 + 0.35 * Math.sin(state.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillText('Press R to play again', canvas.width / 2, y + h - 36);
  ctx.globalAlpha = 1;
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(18, 8, 34, 0.55)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2 - 20);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('Press P to resume', canvas.width / 2, canvas.height / 2 + 30);
}

export function drawScene(ctx, state) {
  ctx.save();
  if (state.shake > 0) {
    const m = state.shake * CONFIG.effects.shakePixels;
    ctx.translate((Math.random() - 0.5) * m * 2, (Math.random() - 0.5) * m * 2);
  }
  drawSky(ctx, state);
  drawStands(ctx, state);
  drawPitch(ctx);
  drawGoals(ctx);
  if (state.phase !== 'title') {
    drawPlayers(ctx, state);
    drawBall(ctx, state);
    drawParticles(ctx, state);
    drawScoreboard(ctx, state);
    drawShotMeter(ctx, state);
    drawHint(ctx, state);
  } else {
    drawPlayers(ctx, state);
    drawBall(ctx, state);
    drawScoreboard(ctx, state);
  }
  drawGoalBanner(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'fulltime') drawFullTime(ctx, state);
  if (state.paused) drawPaused(ctx);
  ctx.restore();
}
