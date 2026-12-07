// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. The pitch, stands, scoreboard, players,
// ball with shadow and speed trail, crowd, confetti and the title / goal / full-time panels
// are all drawn here, with big text that stays readable when the screenshot is shrunk.
import { BALL_RADIUS, FIELD, FONT, GOAL, MATCH, PALETTE, PITCH, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// Deterministic crowd dots: a hash of the seat index, so every frame draws the same crowd.
function crowdHash(i) {
  let h = (i * 2654435761) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const CROWD_COLORS = ['#e63946', '#f2c94c', '#ffffff', '#2a6fd6', '#7ee081', '#ff9f5a', '#c77dff'];

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width; canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
  }
  resize();
  window.addEventListener('resize', resize);

  function text(value, x, y, size, color, align = 'center', weight = 700) {
    const key = `${size}/${weight}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'middle';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function mmss(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function drawStands(state) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stands above and below the pitch: rows of crowd dots that jump when excited.
    for (const band of [{ y: 64, h: 38 }, { y: 626, h: 52 }]) {
      context.fillStyle = PALETTE.stand;
      context.fillRect(0, band.y, FIELD.width, band.h);
      context.fillStyle = PALETTE.standRoof;
      context.fillRect(0, band.y, FIELD.width, 5);
      const cols = 96;
      for (let i = 0; i < cols * 2; i += 1) {
        const r1 = crowdHash(i * 2 + 1);
        const r2 = crowdHash(i * 2 + 2);
        const x = 8 + r1 * (FIELD.width - 16);
        const row = i % 2;
        const jump = state.crowd * Math.abs(Math.sin(state.time * 9 + i * 1.7)) * 9;
        const y = band.y + 12 + row * 15 - jump;
        context.fillStyle = CROWD_COLORS[Math.floor(r2 * CROWD_COLORS.length)];
        context.beginPath();
        context.arc(x, y, 4.4, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Advertising boards along the pitch edges.
    context.fillStyle = '#101828';
    context.fillRect(PITCH.x - 6, PITCH.y - 8, PITCH.width + 12, 8);
    context.fillRect(PITCH.x - 6, PITCH.y + PITCH.height, PITCH.width + 12, 8);
    text('RIVERSIDE CUP  •  PLAY IT LOUD  •  FIRST TO 3 WINS THE CUP', FIELD.width / 2, PITCH.y - 4, 11, '#7d8aa0', 'center', 600);
  }

  function drawPitch() {
    // Mown stripes.
    const stripes = 10;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle + spot.
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 74, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, six-yard boxes and spots, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(gx, gx + dir * 168), PITCH.y + 96, 168, PITCH.height - 192);
      context.strokeRect(Math.min(gx, gx + dir * 64), PITCH.y + 168, 64, PITCH.height - 336);
      context.beginPath();
      context.arc(gx + dir * 118, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
      context.fill();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        context.beginPath();
        context.arc(gx, cy, 14, 0, Math.PI * 2);
        context.stroke();
      }
    }
    // Goals: white frame + net hatching, sticking out of each end.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? -1 : 1;
      const cy = PITCH.y + PITCH.height / 2;
      context.fillStyle = 'rgba(232,238,242,0.16)';
      context.fillRect(Math.min(gx, gx + dir * GOAL.depth), cy - GOAL.halfWidth, GOAL.depth, GOAL.halfWidth * 2);
      context.strokeStyle = PALETTE.goalNet;
      context.lineWidth = 4;
      context.strokeRect(Math.min(gx, gx + dir * GOAL.depth), cy - GOAL.halfWidth, GOAL.depth, GOAL.halfWidth * 2);
      context.lineWidth = 1;
      context.strokeStyle = 'rgba(232,238,242,0.55)';
      for (let i = 1; i < 4; i += 1) {
        context.beginPath();
        context.moveTo(gx + dir * ((GOAL.depth * i) / 4), cy - GOAL.halfWidth);
        context.lineTo(gx + dir * ((GOAL.depth * i) / 4), cy + GOAL.halfWidth);
        context.stroke();
      }
      for (let i = 1; i < 6; i += 1) {
        context.beginPath();
        context.moveTo(Math.min(gx, gx + dir * GOAL.depth), cy - GOAL.halfWidth + (GOAL.halfWidth * 2 * i) / 6);
        context.lineTo(Math.max(gx, gx + dir * GOAL.depth), cy - GOAL.halfWidth + (GOAL.halfWidth * 2 * i) / 6);
        context.stroke();
      }
    }
  }

  function drawScoreboard(state) {
    const w = 620; const h = 52; const x = (FIELD.width - w) / 2; const y = 8;
    context.fillStyle = PALETTE.scoreboard;
    roundRect(x, y, w, h, 10); context.fill();
    context.strokeStyle = PALETTE.scoreboardEdge; context.lineWidth = 2.5;
    roundRect(x, y, w, h, 10); context.stroke();
    // Team chips.
    context.fillStyle = TEAMS.red.shirt;
    roundRect(x + 14, y + 11, 64, 30, 6); context.fill();
    text('RED', x + 46, y + 27, 20, '#ffffff');
    context.fillStyle = TEAMS.blue.shirt;
    roundRect(x + w - 78, y + 11, 64, 30, 6); context.fill();
    text('BLU', x + w - 46, y + 27, 20, '#ffffff');
    text(`${state.score.red}  —  ${state.score.blue}`, FIELD.width / 2, y + 26, 34, PALETTE.text);
    text(mmss(state.clock), FIELD.width / 2 + 150, y + 27, 24, PALETTE.gold);
    text(`FIRST TO ${MATCH.firstTo}`, FIELD.width / 2 - 150, y + 27, 13, PALETTE.muted, 'center', 600);
  }

  function drawPlayers(state, screen) {
    const celebrating = state.phase === 'goal';
    for (let i = 0; i < state.players.length; i += 1) {
      const p = state.players[i];
      const team = TEAMS[p.team];
      let py = p.y;
      if (celebrating && p.team === state.goalTeam) py -= Math.abs(Math.sin(state.time * 10 + i)) * 10;
      // Shadow.
      context.fillStyle = PALETTE.shadow;
      context.beginPath();
      context.ellipse(p.x, p.y + 13, 14, 5, 0, 0, Math.PI * 2);
      context.fill();
      // Controlled-player ring + arrow.
      if (i === state.controlled && screen === SCREEN_PLAY) {
        context.strokeStyle = PALETTE.gold; context.lineWidth = 3;
        context.beginPath(); context.arc(p.x, py, 23, 0, Math.PI * 2); context.stroke();
        context.fillStyle = PALETTE.gold;
        context.beginPath();
        context.moveTo(p.x, py - 32); context.lineTo(p.x - 7, py - 22); context.lineTo(p.x + 7, py - 22);
        context.closePath(); context.fill();
      }
      // Shirt: circle with number, shorts stripe below.
      context.fillStyle = team.shirt;
      context.beginPath(); context.arc(p.x, py, 15, 0, Math.PI * 2); context.fill();
      context.strokeStyle = 'rgba(255,255,255,0.85)'; context.lineWidth = 2;
      context.beginPath(); context.arc(p.x, py, 15, 0, Math.PI * 2); context.stroke();
      context.fillStyle = team.shorts;
      context.fillRect(p.x - 8, py + 9, 16, 5);
      text(String(p.num), p.x, py + 1, 14, '#ffffff');
      // Goalkeeper gloves: white ring.
      if (p.role === 'GK') {
        context.strokeStyle = '#ffffff'; context.lineWidth = 2.5;
        context.beginPath(); context.arc(p.x, py, 18, 0, Math.PI * 2); context.stroke();
      }
      // Stamina bar under the controlled player.
      if (i === state.controlled && screen === SCREEN_PLAY) {
        context.fillStyle = 'rgba(0,0,0,0.55)';
        context.fillRect(p.x - 22, py + 24, 44, 6);
        context.fillStyle = p.stamina < 25 ? '#e63946' : '#7ee081';
        context.fillRect(p.x - 22, py + 24, 44 * clamp(p.stamina / 100, 0, 1), 6);
      }
    }
  }

  function drawBall(state) {
    const b = state.ball;
    const speed = Math.hypot(b.vx, b.vy);
    // Trail when fast.
    if (speed > 380) {
      for (let i = 0; i < b.trail.length; i += 1) {
        const t = b.trail[i];
        const a = 0.28 * (1 - i / b.trail.length);
        context.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
        context.beginPath(); context.arc(t.x, t.y, BALL_RADIUS * (1 - i / (b.trail.length + 4)), 0, Math.PI * 2); context.fill();
      }
    }
    const lift = b.z * 26; // loft raises the ball above its shadow
    // Shadow stays on the ground, shrinking as the ball rises.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(b.x, b.y + 8, 11 * (1 - Math.min(b.z, 2) * 0.18), 4.5, 0, 0, Math.PI * 2);
    context.fill();
    const by = b.y - lift;
    context.fillStyle = PALETTE.ball;
    context.beginPath(); context.arc(b.x, by, BALL_RADIUS, 0, Math.PI * 2); context.fill();
    context.strokeStyle = '#1c2433'; context.lineWidth = 1.5;
    context.beginPath(); context.arc(b.x, by, BALL_RADIUS, 0, Math.PI * 2); context.stroke();
    context.fillStyle = '#1c2433';
    context.beginPath(); context.arc(b.x, by, 3.2, 0, Math.PI * 2); context.fill();
    context.beginPath(); context.arc(b.x - 6, by - 4, 1.8, 0, Math.PI * 2); context.fill();
    context.beginPath(); context.arc(b.x + 6, by - 4, 1.8, 0, Math.PI * 2); context.fill();
    context.beginPath(); context.arc(b.x - 5, by + 5, 1.8, 0, Math.PI * 2); context.fill();
    context.beginPath(); context.arc(b.x + 5, by + 5, 1.8, 0, Math.PI * 2); context.fill();
  }

  function drawParticles(state) {
    for (const pt of state.particles) {
      context.globalAlpha = clamp(pt.life, 0, 1);
      context.fillStyle = pt.color;
      context.fillRect(pt.x, pt.y, pt.size, pt.size * 0.6);
    }
    context.globalAlpha = 1;
  }

  function drawHud(state) {
    // Shot power bar: fills while the controlled carrier holds shoot.
    if (state.charge > 0.02) {
      const w = 220; const x = (FIELD.width - w) / 2; const y = PITCH.y + PITCH.height + 14;
      context.fillStyle = 'rgba(0,0,0,0.6)';
      roundRect(x - 6, y - 6, w + 12, 22, 8); context.fill();
      context.fillStyle = '#26303f';
      context.fillRect(x, y, w, 10);
      context.fillStyle = state.charge > 0.66 ? '#e63946' : PALETTE.gold;
      context.fillRect(x, y, w * state.charge, 10);
      text('SHOT POWER', FIELD.width / 2, y + 24, 11, PALETTE.text, 'center', 700);
    }
    text('WASD / arrows move  •  J or click: pass  •  hold K: shoot  •  Shift: sprint  •  P: pause', FIELD.width / 2, 712, 13, PALETTE.muted, 'center', 600);
  }

  function panel(x, y, w, h) {
    context.fillStyle = 'rgba(8,12,22,0.88)';
    roundRect(x, y, w, h, 16); context.fill();
    context.strokeStyle = PALETTE.scoreboardEdge; context.lineWidth = 2;
    roundRect(x, y, w, h, 16); context.stroke();
  }

  function drawTitle(state) {
    context.fillStyle = 'rgba(6,10,20,0.45)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(290, 180, 700, 340);
    text('⚽  RIVERSIDE CUP', FIELD.width / 2, 232, 52, PALETTE.text);
    text('Five-a-side football under the lights', FIELD.width / 2, 282, 22, PALETTE.gold);
    text('RED vs BLU  •  2:00 on the clock  •  first to 3 takes the cup', FIELD.width / 2, 322, 18, PALETTE.muted, 'center', 600);
    text('Move  WASD / arrows      Pass  J or click', FIELD.width / 2, 372, 18, PALETTE.text, 'center', 600);
    text('Shoot  hold K for power      Sprint  Shift', FIELD.width / 2, 402, 18, PALETTE.text, 'center', 600);
    text('Press SPACE or click to kick off', FIELD.width / 2, 462, 22, PALETTE.gold);
    text('Build your attack — passing beats chasing the ball', FIELD.width / 2, 496, 15, PALETTE.muted, 'center', 600);
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.goalTeam];
    context.fillStyle = 'rgba(6,10,20,0.35)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(340, 250, 600, 150);
    text('GOAL!', FIELD.width / 2, 302, 64, PALETTE.gold);
    text(`${team.name} scores  •  ${state.score.red} — ${state.score.blue}`, FIELD.width / 2, 358, 24, PALETTE.text);
  }

  function drawOver(state, best) {
    context.fillStyle = 'rgba(6,10,20,0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(330, 170, 620, 360);
    text('FULL TIME', FIELD.width / 2, 222, 48, PALETTE.text);
    const winner = state.score.red === state.score.blue ? 'DRAW' : state.score.red > state.score.blue ? 'RED WIN THE CUP!' : 'BLU WIN THE CUP!';
    text(winner, FIELD.width / 2, 282, 26, state.score.red === state.score.blue ? PALETTE.muted : PALETTE.gold);
    text(`${state.score.red}  —  ${state.score.blue}`, FIELD.width / 2, 348, 56, PALETTE.text);
    text(`Shots  RED ${state.shots.red}   •   BLU ${state.shots.blue}`, FIELD.width / 2, 412, 18, PALETTE.muted, 'center', 600);
    if (best > 0) text(`Best cup result: ${best}`, FIELD.width / 2, 444, 16, PALETTE.muted, 'center', 600);
    text('Press SPACE or click to play again', FIELD.width / 2, 486, 20, PALETTE.gold);
  }

  function drawPaused() {
    context.fillStyle = 'rgba(6,10,20,0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(440, 280, 400, 140);
    text('PAUSED', FIELD.width / 2, 330, 40, PALETTE.text);
    text('Press P or SPACE to resume', FIELD.width / 2, 378, 18, PALETTE.muted, 'center', 600);
  }

  function draw(state, screen, best) {
    drawStands(state);
    drawPitch();
    drawPlayers(state, screen);
    drawBall(state);
    drawParticles(state);
    drawScoreboard(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state);
    if (state.phase === 'goal') drawGoalBanner(state);
    if (screen === SCREEN_TITLE) drawTitle(state);
    if (screen === SCREEN_OVER) drawOver(state, best);
    if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw, resize, view };
}
