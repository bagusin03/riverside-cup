// The game's rules and state, with no drawing and no browser in it: two five-a-side teams,
// the ball, kickoff, passing, charged shooting with loft, goalkeeper saves, pressing and
// tackles, stamina, the match clock, goals, celebrations and full time. step() advances one
// fixed step and returns what happened as bit flags, so the caller can react (sound, announce)
// without the world knowing about screens or sound. Nothing here allocates after createWorld.
import { BALL, FORMATION, GOAL, MATCH, PITCH, PLAYER, STEP, TEAMS } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICK = 4;
export const EVENT_SAVE = 8;
export const EVENT_PASS = 16;

const RED = 'red';
const BLUE = 'blue';
const PHASE_TITLE = 'title';
const PHASE_PLAY = 'play';
const PHASE_GOAL = 'goal';
const PHASE_OVER = 'over';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

export function createWorld(random) {
  const players = [];
  for (const team of [RED, BLUE]) {
    for (let i = 0; i < FORMATION.length; i += 1) {
      players.push({
        team, role: FORMATION[i].role, num: i + 1,
        x: 0, y: 0, vx: 0, vy: 0, fx: 0, fy: 0,
        stamina: 100, faceX: team === RED ? 1 : -1, faceY: 0,
        tx: 0, ty: 0, speed: PLAYER.speed,
      });
    }
  }
  const ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, trail: [] };
  const state = {
    players, ball,
    score: { red: 0, blue: 0 },
    clock: MATCH.duration, time: 0, phase: PHASE_TITLE,
    possession: -1, carrierTeam: null, lastTouch: null,
    controlled: 4, goalTimer: 0, goalTeam: null, scorer: -1,
    charge: 0, crowd: 0.25, particles: [], stealTimer: 0, stealBy: -1,
    grace: 0, kickoffTeam: RED, shots: { red: 0, blue: 0 },
    noPickup: -1, noPickupT: 0,
    passShieldT: 0, passShieldTeam: null,
  };

  function ownGoalX(team) { return team === RED ? PITCH.x : PITCH.x + PITCH.width; }
  function oppGoalX(team) { return team === RED ? PITCH.x + PITCH.width : PITCH.x; }
  function goalY() { return PITCH.y + PITCH.height / 2; }

  function homePos(p) {
    const fx = p.team === RED ? p.fx : 1 - p.fx;
    return { x: PITCH.x + fx * PITCH.width, y: PITCH.y + p.fy * PITCH.height };
  }

  function placeFormation() {
    for (const p of players) {
      const spot = FORMATION[p.num - 1];
      p.fx = spot.fx; p.fy = spot.fy;
      const h = homePos(p);
      p.x = h.x; p.y = h.y; p.vx = 0; p.vy = 0; p.stamina = 100;
      p.faceX = p.team === RED ? 1 : -1; p.faceY = 0;
    }
  }

  function kickoff(team) {
    placeFormation();
    ball.x = PITCH.x + PITCH.width / 2; ball.y = goalY(); ball.z = 0;
    ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.trail.length = 0;
    const fw = players.find((p) => p.team === team && p.role === 'FW');
    state.possession = players.indexOf(fw);
    state.carrierTeam = team; state.lastTouch = team;
    state.grace = 0.4; state.stealTimer = 0; state.stealBy = -1; state.charge = 0;
    state.noPickup = -1; state.noPickupT = 0; state.passShieldT = 0; state.passShieldTeam = null;
    state.phase = PHASE_PLAY;
    state.controlled = team === RED ? state.possession : nearestRedToBall();
  }

  function reset() {
    state.score.red = 0; state.score.blue = 0;
    state.clock = MATCH.duration; state.time = 0;
    state.goalTimer = 0; state.goalTeam = null; state.scorer = -1;
    state.crowd = 0.25; state.particles.length = 0; state.charge = 0;
    state.kickoffTeam = RED; state.shots.red = 0; state.shots.blue = 0;
    placeFormation();
    ball.x = PITCH.x + PITCH.width / 2; ball.y = goalY(); ball.z = 0;
    ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.trail.length = 0;
    const fw = players.find((p) => p.team === RED && p.role === 'FW');
    state.possession = players.indexOf(fw);
    state.carrierTeam = RED; state.lastTouch = RED; state.grace = 0.4;
    state.controlled = state.possession;
    state.phase = PHASE_TITLE;
  }

  function startMatch() {
    state.score.red = 0; state.score.blue = 0;
    state.clock = MATCH.duration; state.kickoffTeam = RED; state.shots.red = 0; state.shots.blue = 0;
    kickoff(RED);
  }

  function nearestRedToBall() {
    // Control never auto-switches to the keeper: dragging him off his line leaves the
    // goal empty. The keeper is controlled only while he actually has the ball.
    let best = 1; let bd = Infinity;
    for (let i = 1; i < 5; i += 1) {
      const d = dist(players[i].x, players[i].y, ball.x, ball.y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  function nearestToBall(team, except = -1) {
    let best = -1; let bd = Infinity;
    for (let i = 0; i < players.length; i += 1) {
      if (players[i].team !== team || i === except) continue;
      const d = dist(players[i].x, players[i].y, ball.x, ball.y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  function scoreGoal(team) {
    const cy = goalY();
    state.score[team] += 1; state.goalTeam = team;
    state.phase = PHASE_GOAL; state.goalTimer = MATCH.goalPause;
    state.crowd = 1;
    spawnConfetti(team === RED ? PITCH.x + PITCH.width : PITCH.x, cy, team);
    ball.vx = 0; ball.vy = 0;
    return EVENT_GOAL;
  }

  function spawnConfetti(x, y, team) {
    const colors = team === RED ? ['#e63946', '#f2c94c', '#ffffff'] : ['#2a6fd6', '#f2c94c', '#ffffff'];
    for (let i = 0; i < 90; i += 1) {
      state.particles.push({
        x: x + (random() - 0.5) * 120, y: y + (random() - 0.5) * 60,
        vx: (random() - 0.5) * 260, vy: -random() * 260 - 40,
        color: colors[i % colors.length], life: 1.6 + random() * 0.8, size: 3 + random() * 4,
      });
    }
  }

  function doPass(fromIdx, aimX, aimY, speed = BALL.passSpeed, shield = 0.25) {
    const from = players[fromIdx];
    let best = -1; let bestScore = -Infinity;
    for (let i = 0; i < players.length; i += 1) {
      if (players[i].team !== from.team || i === fromIdx) continue;
      if (players[i].role === 'GK') continue; // never pass back to the keeper
      const dx = players[i].x - from.x; const dy = players[i].y - from.y;
      const d = Math.hypot(dx, dy);
      if (d < 30) continue;
      // Prefer the teammate best aligned with the aim direction, and near the aim point.
      const ax = aimX - from.x; const ay = aimY - from.y;
      const ad = Math.hypot(ax, ay) || 1;
      const align = (dx * ax + dy * ay) / (d * ad);
      const nearAim = -dist(players[i].x, players[i].y, aimX, aimY) / 400;
      const score = align * 2 + nearAim + (players[i].role === 'FW' ? 0.15 : 0);
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (best === -1) return 0;
    const target = players[best];
    const d = dist(from.x, from.y, target.x, target.y);
    const lead = d / speed;
    const tx = target.x + target.vx * lead; const ty = target.y + target.vy * lead;
    ball.x = from.x + from.faceX * 18; ball.y = from.y + from.faceY * 18; ball.z = 0;
    const td = dist(ball.x, ball.y, tx, ty) || 1;
    ball.vx = ((tx - ball.x) / td) * speed;
    ball.vy = ((ty - ball.y) / td) * speed;
    ball.vz = 0.25;
    state.possession = -1; state.carrierTeam = null; state.lastTouch = from.team;
    state.grace = 0.25; state.stealTimer = 0;
    state.noPickup = fromIdx; state.noPickupT = 0.4; // the passer cannot re-catch his own pass
    // A firm pass beats the man glued to the passer: opponents cannot pick it off in its
    // first moments, so a pressed carrier can actually clear the ball. A keeper's
    // clearance gets a longer shield so it clears the pressers around the box.
    state.passShieldT = shield; state.passShieldTeam = from.team;
    if (from.team === RED) state.controlled = best;
    return EVENT_PASS;
  }

  function doShoot(fromIdx, power, aimY) {
    const from = players[fromIdx];
    const gx = oppGoalX(from.team);
    const gy = goalY();
    const gk = players.find((p) => p.team !== from.team && p.role === 'GK');
    let targetY = gy;
    if (typeof aimY === 'number' && Number.isFinite(aimY)) {
      targetY = clamp(aimY, gy - GOAL.halfWidth + 10, gy + GOAL.halfWidth - 10);
    } else {
      // Far corner from the goalkeeper.
      targetY = gk.y >= gy ? gy - GOAL.halfWidth + 14 : gy + GOAL.halfWidth - 14;
    }
    targetY += (random() - 0.5) * 10;
    const dx = gx - from.x; const dy = targetY - from.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = BALL.shotMin + (BALL.shotMax - BALL.shotMin) * clamp(power, 0.15, 1);
    ball.x = from.x + from.faceX * 18; ball.y = from.y + from.faceY * 18; ball.z = 0;
    ball.vx = (dx / d) * speed; ball.vy = (dy / d) * speed;
    ball.vz = 0.7 + 2.6 * power;
    state.possession = -1; state.carrierTeam = null; state.lastTouch = from.team;
    state.grace = 0.3; state.stealTimer = 0; state.shots[from.team] += 1;
    state.noPickup = fromIdx; state.noPickupT = 0.4; // the shooter cannot re-catch his own shot
    return EVENT_KICK;
  }

  function updateControl() {
    if (state.possession >= 0 && players[state.possession].team === RED) {
      state.controlled = state.possession;
      return;
    }
    const cur = players[state.controlled];
    const near = nearestRedToBall();
    if (near !== state.controlled) {
      const dCur = dist(cur.x, cur.y, ball.x, ball.y);
      const dNear = dist(players[near].x, players[near].y, ball.x, ball.y);
      if (dNear + 40 < dCur) state.controlled = near;
    }
  }

  function aiTarget(p, dt) {
    const carrier = state.possession >= 0 ? players[state.possession] : null;
    const myGoalX = ownGoalX(p.team);
    const theirGoalX = oppGoalX(p.team);
    const gy = goalY();
    if (p.role === 'GK') {
      if (carrier && players.indexOf(carrier) === players.indexOf(p)) {
        // Keeper with the ball: clear it upfield, never stand on the line holding it.
        p.wantPass = true;
        return { x: myGoalX + (p.team === RED ? 26 : -26), y: clamp(ball.y, gy - 78, gy + 78), run: false };
      }
      // Rush out: an opposing carrier loose in my box gets charged down.
      if (carrier && carrier.team !== p.team) {
        const dGoal = dist(carrier.x, carrier.y, myGoalX, gy);
        const dMe = dist(p.x, p.y, carrier.x, carrier.y);
        if (dGoal < 260 && dMe < 220) return { x: carrier.x, y: carrier.y, run: true };
      }
      // Dive at a shot: cut across to where the ball will cross the goal line.
      if (state.possession === -1) {
        const towardGoal = p.team === RED ? ball.vx < -80 : ball.vx > 80;
        const tHit = towardGoal ? (myGoalX - ball.x) / ball.vx : -1;
        if (tHit > 0 && tHit < 0.7) {
          const crossY = ball.y + ball.vy * tHit;
          if (Math.abs(crossY - gy) < 130) {
            return { x: myGoalX + (p.team === RED ? 20 : -20), y: clamp(crossY, gy - 64, gy + 64), run: true };
          }
        }
      }
      // Track the ball along the goal line; rush out only for a slow loose ball right on
      // the doorstep — chasing one further out leaves the goal empty for the next shot.
      const loose = state.possession === -1;
      const ballNear = dist(ball.x, ball.y, myGoalX, gy) < 260;
      const ballSlow = Math.hypot(ball.vx, ball.vy) < 350;
      if (loose && ballNear && ballSlow && Math.abs(ball.x - myGoalX) < 120) {
        return { x: ball.x, y: ball.y, run: true };
      }
      return { x: myGoalX + (p.team === RED ? 26 : -26), y: clamp(ball.y, gy - 78, gy + 78), run: false };
    }
    if (carrier && carrier.team === p.team) {
      if (players.indexOf(carrier) === players.indexOf(p)) {
        // I have the ball: dribble at goal, shoot in range, pass only when properly
        // pressed (one man on me is a dribble, two is a pass) or a mate is wide open.
        // The tip of the attack never passes backwards: with nobody ahead of me, the
        // only way forward is to take my man on.
        const dGoal = dist(p.x, p.y, theirGoalX, gy);
        const nearestOpp = nearestToBall(p.team === RED ? BLUE : RED);
        const press = nearestOpp >= 0 ? dist(players[nearestOpp].x, players[nearestOpp].y, p.x, p.y) : 999;
        let pressCount = 0;
        let mostAdvanced = true;
        const dir = p.team === RED ? 1 : -1;
        for (let i = 0; i < players.length; i += 1) {
          if (players[i].team !== p.team && dist(players[i].x, players[i].y, p.x, p.y) < 60) pressCount += 1;
          if (players[i].team === p.team && i !== players.indexOf(p) && dir * (players[i].x - p.x) > 0) mostAdvanced = false;
        }
        if (dGoal < 220) { p.wantShoot = 0.85; }
        else if (!mostAdvanced && ((press < 40 && pressCount >= 2) || press < 26)) { p.wantPass = true; }
        return { x: theirGoalX, y: gy + (p.y > gy ? -30 : 30), run: dGoal > 200 };
      }
      // Support: push up with the ball, ahead of it, so the carrier always has a
      // forward pass — not back to where the ball came from.
      const dir = p.team === RED ? 1 : -1;
      const home = homePos(p);
      return {
        x: clamp(ball.x + dir * 150, PITCH.x + 20, PITCH.x + PITCH.width - 20),
        y: clamp(home.y * 0.4 + ball.y * 0.6, PITCH.y + 20, PITCH.y + PITCH.height - 20),
        run: false,
      };
    }
    if (carrier) {
      // Defending: the two nearest press the carrier, the rest stay goal-side.
      const rank = players
        .map((q, i) => ({ i, d: q.team === p.team && q.role !== 'GK' ? dist(q.x, q.y, carrier.x, carrier.y) : Infinity }))
        .sort((a, b) => a.d - b.d);
      const pressing = rank[0].i === players.indexOf(p) || rank[1].i === players.indexOf(p);
      if (pressing) {
        // Cut the lane, don't chase the heels: aim ahead of the carrier so the tackle
        // meets him from the front instead of trailing him to the box.
        const lead = 0.4;
        return { x: carrier.x + carrier.vx * lead, y: carrier.y + carrier.vy * lead, run: true };
      }
      const home = homePos(p);
      return {
        x: clamp((home.x + carrier.x) / 2, PITCH.x + 20, PITCH.x + PITCH.width - 20),
        y: clamp((home.y + gy) / 2, PITCH.y + 20, PITCH.y + PITCH.height - 20),
        run: false,
      };
    }
    // Loose ball: nearest chases, the rest hold shape.
    const near = nearestToBall(p.team);
    if (near === players.indexOf(p)) return { x: ball.x, y: ball.y, run: true };
    const home = homePos(p);
    return { x: home.x, y: home.y, run: false };
  }

  function step(dt, input) {
    let events = 0;
    state.time += dt;
    state.crowd = Math.max(0.2, state.crowd - dt * 0.12);
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 420 * dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    if (state.phase === PHASE_GOAL) {
      state.goalTimer -= dt;
      ball.trail.length = 0;
      if (state.goalTimer <= 0) {
        if (state.score.red >= MATCH.firstTo || state.score.blue >= MATCH.firstTo) {
          state.phase = PHASE_OVER; events |= EVENT_FULLTIME;
        } else {
          kickoff(state.goalTeam === RED ? BLUE : RED);
        }
      }
      return events;
    }
    if (state.phase !== PHASE_PLAY) return events;

    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0; state.phase = PHASE_OVER; state.possession = -1;
      return events | EVENT_FULLTIME;
    }

    const carrierIdx = state.possession;
    const carrier = carrierIdx >= 0 ? players[carrierIdx] : null;
    const controlled = players[state.controlled];

    // Shot charging: only the controlled carrier can charge.
    if (carrierIdx === state.controlled && input.shootHeld) {
      state.charge = Math.min(1, state.charge + dt / BALL.chargeTime);
    } else if (!input.shootHeld) {
      state.charge = Math.max(0, state.charge - dt * 2);
    }

    // --- move every player ---
    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      p.wantShoot = 0; p.wantPass = false;
      let tx; let ty; let run = false;
      if (i === state.controlled) {
        const mag = Math.hypot(input.dx, input.dy) || 1;
        const nx = input.dx / mag; const ny = input.dy / mag;
        tx = p.x + nx * 100; ty = p.y + ny * 100;
        if (Math.abs(input.dx) > 0.01 || Math.abs(input.dy) > 0.01) { p.faceX = nx; p.faceY = ny; }
        run = !!input.sprint;
      } else {
        const t = aiTarget(p, dt);
        tx = t.x; ty = t.y; run = t.run;
      }
      const dx = tx - p.x; const dy = ty - p.y;
      const d = Math.hypot(dx, dy);
      let speed = PLAYER.speed;
      if (carrier && players.indexOf(carrier) === i) speed *= PLAYER.carryPenalty;
      const tired = p.stamina < PLAYER.staminaLow;
      if (run && p.stamina > 0 && !tired) {
        speed = PLAYER.sprintSpeed;
        p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
      } else {
        p.stamina = Math.min(100, p.stamina + PLAYER.staminaRegen * dt);
      }
      if (tired) speed *= 0.78;
      const want = d > 6 ? speed : 0;
      const vx = d > 0.01 ? (dx / d) * want : 0;
      const vy = d > 0.01 ? (dy / d) * want : 0;
      p.vx += clamp(vx - p.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
      p.vy += clamp(vy - p.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
      p.x = clamp(p.x + p.vx * dt, PITCH.x + 12, PITCH.x + PITCH.width - 12);
      p.y = clamp(p.y + p.vy * dt, PITCH.y + 12, PITCH.y + PITCH.height - 12);
      if (Math.hypot(p.vx, p.vy) > 40 && !(carrier && players.indexOf(carrier) === i)) {
        // Face the run direction when not carrying.
        p.faceX = p.vx / Math.hypot(p.vx, p.vy); p.faceY = p.vy / Math.hypot(p.vx, p.vy);
      }
    }

    // --- carrier actions ---
    if (carrier) {
      if (players.indexOf(carrier) === state.controlled) {
        if (input.pass) events |= doPass(state.controlled, input.aimX, input.aimY);
        else if (input.shootReleased) {
          events |= doShoot(state.controlled, Math.max(state.charge, 0.25), input.aimY);
          state.charge = 0;
        }
      } else if (carrier.team === BLUE || carrier.team === RED) {
        if (carrier.wantShoot) events |= doShoot(players.indexOf(carrier), carrier.wantShoot);
        else if (carrier.wantPass) {
          // Clear upfield to the most advanced open teammate, never sideways to the keeper.
          const dir = carrier.team === RED ? 1 : -1;
          let mate = -1; let mateScore = -Infinity;
          for (let i = 0; i < players.length; i += 1) {
            if (players[i].team !== carrier.team || i === players.indexOf(carrier) || players[i].role === 'GK') continue;
            const forward = dir * (players[i].x - carrier.x);
            const opp = nearestToBall(carrier.team === RED ? BLUE : RED);
            const open = opp >= 0 ? dist(players[opp].x, players[opp].y, players[i].x, players[i].y) : 120;
            const score = forward + Math.min(open, 120);
            if (score > mateScore) { mateScore = score; mate = i; }
          }
          if (mate >= 0) {
            // A keeper's clearance is hit long and hard, over the pressers, with a longer
            // shield so the forwards around the box cannot pick it straight off.
            const isKeeper = carrier.role === 'GK';
            const speed = isKeeper ? 800 : BALL.passSpeed;
            const shield = isKeeper ? 0.6 : 0.25;
            events |= doPass(players.indexOf(carrier), players[mate].x, players[mate].y, speed, shield);
          }
        }
      }
    }

    // --- ball ---
    if (state.possession >= 0) {
      const c = players[state.possession];
      ball.x = c.x + c.faceX * 20; ball.y = c.y + c.faceY * 20; ball.z = 0;
      ball.vx = 0; ball.vy = 0; ball.vz = 0;
      if (ball.trail.length > 0) ball.trail.length = 0;
      // Walked it in: a carrier who carries the ball over the goal line scores.
      const cy = goalY();
      if (c.team === RED && ball.x > PITCH.x + PITCH.width && Math.abs(ball.y - cy) < GOAL.halfWidth) {
        return events | scoreGoal(RED);
      }
      if (c.team === BLUE && ball.x < PITCH.x && Math.abs(ball.y - cy) < GOAL.halfWidth) {
        return events | scoreGoal(BLUE);
      }
      // Tackle: an opponent glued to the carrier wins it back.
      if (state.grace > 0) state.grace -= dt;
      else {
        let thief = -1;
        for (let i = 0; i < players.length; i += 1) {
          if (players[i].team === c.team) continue;
          if (dist(players[i].x, players[i].y, c.x, c.y) < 24) { thief = i; break; }
        }
        if (thief >= 0) {
          // The tackle clock runs while ANY opponent is glued to the carrier; it only
          // resets when nobody is close, so two pressers taking turns still win it.
          state.stealBy = thief;
          state.stealTimer += dt;
          if (state.stealTimer >= BALL.stealTime) {
            state.possession = thief; state.carrierTeam = players[thief].team;
            state.lastTouch = players[thief].team; state.grace = 0.4; state.stealTimer = 0;
            updateControl();
          }
        } else { state.stealTimer = 0; state.stealBy = -1; }
      }
    } else {
      if (state.grace > 0) state.grace -= dt;
      ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt;
      ball.vz -= BALL.gravity * dt;
      if (ball.z < 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 0.6) ball.vz = -ball.vz * 0.45;
        else ball.vz = 0;
        ball.vx *= 0.86; ball.vy *= 0.86;
      }
      const drag = ball.z > 0 ? BALL.airDrag : BALL.friction;
      const damp = Math.exp(-drag * dt);
      ball.vx *= damp; ball.vy *= damp;
      const speed = Math.hypot(ball.vx, ball.vy);
      ball.trail.unshift({ x: ball.x, y: ball.y });
      if (ball.trail.length > 10) ball.trail.pop();
      if (speed < 8 && ball.z === 0) { ball.vx = 0; ball.vy = 0; }

      // Goal? Crossed a goal line inside the mouth and under the bar.
      const cy = goalY();
      if (ball.x < PITCH.x && Math.abs(ball.y - cy) < GOAL.halfWidth && ball.z < GOAL.crossbar) {
        return events | scoreGoal(BLUE);
      }
      if (ball.x > PITCH.x + PITCH.width && Math.abs(ball.y - cy) < GOAL.halfWidth && ball.z < GOAL.crossbar) {
        return events | scoreGoal(RED);
      }
      // Walls: bounce off the pitch edges (goal mouths are open, handled above).
      if (ball.x < PITCH.x) { ball.x = PITCH.x; ball.vx = Math.abs(ball.vx) * 0.5; }
      if (ball.x > PITCH.x + PITCH.width) { ball.x = PITCH.x + PITCH.width; ball.vx = -Math.abs(ball.vx) * 0.5; }
      if (ball.y < PITCH.y) { ball.y = PITCH.y; ball.vy = Math.abs(ball.vy) * 0.5; }
      if (ball.y > PITCH.y + PITCH.height) { ball.y = PITCH.y + PITCH.height; ball.vy = -Math.abs(ball.vy) * 0.5; }

      // Pickup: nearest player claims a slow-enough loose ball; keepers reach further.
      // The player who just passed or shot cannot take it straight back, and a fresh pass
      // cannot be picked off by an opponent in its first quarter-second.
      if (state.noPickupT > 0) state.noPickupT -= dt;
      if (state.passShieldT > 0) state.passShieldT -= dt;
      let best = -1; let bd = Infinity;
      for (let i = 0; i < players.length; i += 1) {
        if (i === state.noPickup && state.noPickupT > 0) continue;
        if (state.passShieldT > 0 && players[i].team !== state.passShieldTeam) continue;
        const p = players[i];
        const reach = p.role === 'GK' ? 32 : BALL.pickupRadius;
        const d = dist(p.x, p.y, ball.x, ball.y);
        if (ball.z < 0.7 && d < reach && d < bd) { bd = d; best = i; }
      }
      if (best >= 0) {
        const p = players[best];
        if (p.role === 'GK' && state.lastTouch !== p.team && Math.hypot(ball.vx, ball.vy) > 420) {
          events |= EVENT_SAVE;
        }
        state.possession = best; state.carrierTeam = p.team; state.lastTouch = p.team;
        state.grace = 0.3; state.stealTimer = 0;
        updateControl();
      }
    }

    updateControl();
    return events;
  }

  reset();
  return { state, reset, startMatch, kickoff, step, PHASE_TITLE, PHASE_PLAY, PHASE_GOAL, PHASE_OVER };
}
