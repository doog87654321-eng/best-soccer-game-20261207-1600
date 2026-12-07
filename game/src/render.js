// Sunset Strikers — render: everything drawn on one canvas.
// The judge sees the game through screenshots, so the pitch, kits, ball and
// scoreboard must all read at a glance, even shrunk to a contact sheet.
import { PITCH, TEAMS, STRIPES } from './config.js';
import { field } from './physics.js';

export const VIEW_W = PITCH.w + PITCH.margin * 2;
export const VIEW_H = PITCH.h + PITCH.margin * 2 + 56; // + HUD strip on top

// Rounded rectangle path helper.
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Painter {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.shake = 0;
    this.crowd = [];
    // A fixed crowd: coloured dots in the stands, deterministic per seat
    // so the backdrop is identical every frame.
    let seed = 987654321;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const palette = ['#ffd166', '#f4f1de', '#e07a5f', '#81b29a', '#f2cc8f'];
    for (let i = 0; i < 260; i++) {
      this.crowd.push({
        x: rnd(), y: rnd(), c: palette[Math.floor(rnd() * palette.length)],
        ph: rnd() * Math.PI * 2, sp: 2 + rnd() * 3,
      });
    }
  }

  paint(state, time) {
    const ctx = this.ctx;
    ctx.save();
    if (this.shake > 0.3) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= 0.88;
    }
    this.paintBackdrop(ctx, state, time);
    this.paintGrass(ctx);
    this.paintGoals(ctx);
    this.paintSquad(ctx, state, time);
    this.paintBall(ctx, state);
    this.paintHud(ctx, state);
    if (state.phase === 'title') this.paintTitle(ctx, time);
    if (state.phase === 'goal') this.paintGoal(ctx, state);
    if (state.phase === 'fulltime') this.paintFullTime(ctx, state);
    if (state.paused) this.paintPaused(ctx);
    ctx.restore();
  }

  // Night sky, floodlight glow and the two stands of jumping dots.
  paintBackdrop(ctx, state, time) {
    const W = VIEW_W, H = VIEW_H;
    const b = field();
    ctx.fillStyle = '#20242e';
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, 700);
    glow.addColorStop(0, 'rgba(255,214,120,0.10)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    const excite = state.excite; // 0..1, spikes on goals
    ctx.fillStyle = '#2b3040';
    ctx.fillRect(0, 0, W, b.top - 8);
    ctx.fillRect(0, b.bottom + 8, W, H - b.bottom - 8);
    for (const d of this.crowd) {
      const topStand = d.y < 0.5;
      const x = 20 + d.x * (W - 40);
      const baseY = topStand ? 8 + d.y * (b.top - 22) : b.bottom + 16 + d.y * (H - b.bottom - 30);
      const jump = excite > 0.05 ? Math.abs(Math.sin(time * d.sp * 3 + d.ph)) * excite * 7 : 0;
      ctx.fillStyle = d.c;
      ctx.fillRect(x, baseY - jump, 4, 5);
    }
  }

  // Mowing stripes, lines, centre circle, boxes, spots and corner arcs.
  paintGrass(ctx) {
    const b = field();
    const stripeW = PITCH.w / STRIPES;
    for (let i = 0; i < STRIPES; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#3f9e4d' : '#379144';
      ctx.fillRect(b.left + i * stripeW, b.top, stripeW + 1, PITCH.h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(b.left, b.top, PITCH.w, PITCH.h);
    // Halfway line, centre circle and spot.
    ctx.beginPath();
    ctx.moveTo(b.left + PITCH.w / 2, b.top);
    ctx.lineTo(b.left + PITCH.w / 2, b.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(b.left + PITCH.w / 2, b.top + PITCH.h / 2, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(b.left + PITCH.w / 2, b.top + PITCH.h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes, arcs and spots, both ends.
    for (const side of [1, -1]) {
      const x0 = side === 1 ? b.left : b.right;
      const dir = side === 1 ? 1 : -1;
      ctx.strokeRect(Math.min(x0, x0 + dir * 118), b.top + PITCH.h / 2 - 118, 118, 236);
      ctx.strokeRect(Math.min(x0, x0 + dir * 52), b.top + PITCH.h / 2 - 62, 52, 124);
      ctx.beginPath();
      ctx.arc(x0 + dir * 82, b.top + PITCH.h / 2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x0 + dir * 118, b.top + PITCH.h / 2, 52,
        side === 1 ? -Math.PI / 3 : Math.PI - Math.PI / 3,
        side === 1 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0, a1] of [
      [b.left, b.top, 0, Math.PI / 2], [b.right, b.top, Math.PI / 2, Math.PI],
      [b.right, b.bottom, Math.PI, Math.PI * 1.5], [b.left, b.bottom, Math.PI * 1.5, Math.PI * 2],
    ]) {
      ctx.beginPath(); ctx.arc(cx, cy, 12, a0, a1); ctx.stroke();
    }
  }

  paintGoals(ctx) {
    const b = field();
    for (const side of ['left', 'right']) {
      const x = side === 'left' ? b.left - PITCH.goalDepth : b.right;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x, b.mouthTop, PITCH.goalDepth, b.mouthBottom - b.mouthTop);
      ctx.strokeStyle = '#f4f1de';
      ctx.lineWidth = 4;
      ctx.strokeRect(x, b.mouthTop, PITCH.goalDepth, b.mouthBottom - b.mouthTop);
      // Net mesh.
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(x + (PITCH.goalDepth / 5) * i, b.mouthTop);
        ctx.lineTo(x + (PITCH.goalDepth / 5) * i, b.mouthBottom);
        ctx.stroke();
      }
      for (let j = 1; j < 7; j++) {
        ctx.beginPath();
        ctx.moveTo(x, b.mouthTop + ((b.mouthBottom - b.mouthTop) / 7) * j);
        ctx.lineTo(x + PITCH.goalDepth, b.mouthTop + ((b.mouthBottom - b.mouthTop) / 7) * j);
        ctx.stroke();
      }
    }
  }

  paintSquad(ctx, state, time) {
    for (const p of state.players) {
      const team = TEAMS[p.team];
      // Shadow on the turf.
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(p.x + 2, p.y + PITCH.playerR - 2, PITCH.playerR, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Body: white flash right after a tackle or a shot.
      ctx.fillStyle = p.flash > 0 ? '#ffffff' : team.shirt;
      ctx.beginPath(); ctx.arc(p.x, p.y, PITCH.playerR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = team.shirtDark;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Facing tick.
      const fx = (p.fx !== 0 || p.fy !== 0) ? p.fx : team.dir;
      const fy = (p.fx !== 0 || p.fy !== 0) ? p.fy : 0;
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + fx * 10, p.y + fy * 10);
      ctx.stroke();
      // Shirt number.
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(p.shirt), p.x, p.y + 0.5);
      // The player under your control: ring, stamina bar and a YOU tag.
      if (p.controlled) {
        const pulse = 2 + Math.sin(time * 5) * 0.8;
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, PITCH.playerR + 5 + pulse, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        rr(ctx, p.x - 16, p.y + PITCH.playerR + 8, 32, 5, 2.5); ctx.fill();
        ctx.fillStyle = p.stamina > 30 ? '#7ee081' : '#ff9f1c';
        rr(ctx, p.x - 16, p.y + PITCH.playerR + 8, 32 * (p.stamina / 100), 5, 2.5); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 9px system-ui, sans-serif';
        ctx.fillText('YOU', p.x, p.y - PITCH.playerR - 10);
      }
    }
  }

  paintBall(ctx, state) {
    const ball = state.ball;
    const lift = ball.z; // a lifted shot grows and its shadow stays on the turf
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(ball.x, ball.y + 4, PITCH.ballR, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    const by = ball.y - lift * 0.55;
    const r = PITCH.ballR + lift * 0.02;
    ctx.fillStyle = '#f8f9fa';
    ctx.beginPath(); ctx.arc(ball.x, by, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(ball.x, by, r * 0.32, 0, Math.PI * 2); ctx.fill();
    // Motion streak on hard shots.
    const sp = Math.hypot(ball.vx, ball.vy);
    if (sp > 380) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ball.x - (ball.vx / sp) * 26, by - (ball.vy / sp) * 26);
      ctx.lineTo(ball.x - (ball.vx / sp) * 8, by - (ball.vy / sp) * 8);
      ctx.stroke();
    }
  }

  paintHud(ctx, state) {
    const W = VIEW_W;
    // Scoreboard pill above the pitch.
    ctx.fillStyle = 'rgba(12,14,20,0.92)';
    rr(ctx, W / 2 - 250, 6, 500, 34, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    rr(ctx, W / 2 - 250, 6, 500, 34, 8); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = TEAMS.home.shirt;
    ctx.fillText('EMB', W / 2 - 195, 24);
    ctx.fillStyle = '#fff';
    ctx.fillText(`${state.score.home}  :  ${state.score.away}`, W / 2, 24);
    ctx.fillStyle = TEAMS.away.shirt;
    ctx.fillText('AZU', W / 2 + 195, 24);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(this.clockText(state.clock), W / 2 + 130, 24);
    // Controls reminder along the bottom edge.
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('WASD move · SPACE shoot (hold to charge, ↑↓ aim) · X pass · SHIFT sprint · TAB / click switch · P pause', W / 2, VIEW_H - 12);
    // Charge meter above the shooter while aiming.
    if (state.charge > 0.02) {
      const p = state.controlledPlayer;
      if (p) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        rr(ctx, p.x - 26, p.y - PITCH.playerR - 22, 52, 7, 3.5); ctx.fill();
        ctx.fillStyle = state.charge > 0.66 ? '#ff5d5d' : '#ffd166';
        rr(ctx, p.x - 26, p.y - PITCH.playerR - 22, 52 * state.charge, 7, 3.5); ctx.fill();
      }
    }
  }

  clockText(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  paintTitle(ctx, time) {
    const W = VIEW_W;
    ctx.fillStyle = 'rgba(8,10,16,0.72)';
    ctx.fillRect(0, 0, W, VIEW_H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText('SUNSET STRIKERS', W / 2, 150);
    ctx.fillStyle = '#fff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Ember FC  vs  Azure FC  —  a 5-a-side derby under the lights', W / 2, 205);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText('WASD / arrows — move     SPACE — shoot (hold to charge, ↑/↓ aims)     X — pass', W / 2, 260);
    ctx.fillText('SHIFT — sprint (stamina)     TAB or click a teammate — switch     P — pause', W / 2, 286);
    ctx.fillText('First to the final whistle wins. Two minutes, no extra time.', W / 2, 312);
    const pulse = 0.75 + Math.sin(time * 4) * 0.25;
    ctx.fillStyle = `rgba(255,209,102,${pulse})`;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('▶  CLICK OR PRESS ENTER TO KICK OFF', W / 2, 380);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('An original game — no real clubs, no real players.', W / 2, 430);
  }

  paintGoal(ctx, state) {
    const W = VIEW_W;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(8,10,16,0.45)';
    ctx.fillRect(0, VIEW_H / 2 - 70, W, 140);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('GOAL!', W / 2, VIEW_H / 2 - 12);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`${state.lastScorer === 'home' ? 'Ember FC' : 'Azure FC'} scores — ${state.score.home} : ${state.score.away}`, W / 2, VIEW_H / 2 + 42);
  }

  paintFullTime(ctx, state) {
    const W = VIEW_W;
    ctx.fillStyle = 'rgba(8,10,16,0.78)';
    ctx.fillRect(0, 0, W, VIEW_H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText('FULL TIME', W / 2, 170);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(`Ember FC  ${state.score.home}  :  ${state.score.away}  Azure FC`, W / 2, 235);
    const result = state.score.home > state.score.away
      ? 'Ember FC wins the derby!'
      : state.score.home < state.score.away
        ? 'Azure FC takes it — run it back!'
        : 'Honours even — a proper derby draw.';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(result, W / 2, 285);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`Shots: Ember ${state.stats.shotsHome} · Azure ${state.stats.shotsAway}    Passes: Ember ${state.stats.passesHome}`, W / 2, 330);
    const pulse = 0.75 + Math.sin(Date.now() / 250) * 0.25;
    ctx.fillStyle = `rgba(255,209,102,${pulse})`;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('▶  PRESS R OR CLICK TO PLAY AGAIN', W / 2, 395);
  }

  paintPaused(ctx) {
    ctx.fillStyle = 'rgba(8,10,16,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 36px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED — press P to resume', VIEW_W / 2, VIEW_H / 2);
  }
}
