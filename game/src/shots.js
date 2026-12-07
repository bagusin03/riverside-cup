// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot:
// chase the ball, dribble at goal with it, shoot in range, pass when pressed. The frame is
// what a short game really looks like, and the same seed always gives the same frame.
import { MATCH, PITCH, STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 17;
const GOAL_LIMIT_SECONDS = 90;
const END_LIMIT_SECONDS = 200;

/** Input for one step of the autopilot, driving the controlled red player. Exported so the
 * match can be simulated headlessly (tests and balance checks use the same driver). */
export function autopilot(state) {
  const input = { dx: 0, dy: 0, sprint: false, pass: false, shootHeld: false, shootReleased: false, aimX: 640, aimY: 364 };
  const me = state.players[state.controlled];
  const ball = state.ball;
  const carrier = state.possession >= 0 ? state.players[state.possession] : null;
  const goalX = PITCH.x + PITCH.width;
  const goalY = PITCH.y + PITCH.height / 2;
  const myIdx = state.players.indexOf(me);
  let tx; let ty;
  const haveIt = carrier && carrier.team === 'red' && state.players.indexOf(carrier) === state.controlled;
  if (haveIt) {
    // I have it: run at the goal, shoot in range — but pass when pressed and a mate is open.
    tx = goalX; ty = goalY;
    const dGoal = Math.hypot(goalX - me.x, goalY - me.y);
    let nearestBlue = 999; let blueIdx = -1;
    for (let i = 5; i < 10; i += 1) {
      const d = Math.hypot(state.players[i].x - me.x, state.players[i].y - me.y);
      if (d < nearestBlue) { nearestBlue = d; blueIdx = i; }
    }
    // Best open mate ahead: forward progress plus space around him.
    let mate = -1; let mateScore = -Infinity;
    for (let i = 0; i < 5; i += 1) {
      if (i === myIdx) continue;
      const p = state.players[i];
      const forward = p.x - me.x;
      const open = Math.hypot(state.players[blueIdx].x - p.x, state.players[blueIdx].y - p.y);
      const score = forward + Math.min(open, 150);
      if (score > mateScore) { mateScore = score; mate = i; }
    }
    if (nearestBlue < 50 && mate >= 0 && dGoal > 150 && state.players[mate].x - me.x > 30) {
      input.pass = true;
      input.aimX = state.players[mate].x; input.aimY = state.players[mate].y;
    } else if (dGoal < 280) {
      input.shootHeld = true;
      if (state.charge > 0.75) input.shootReleased = true;
      input.aimY = ball.y > goalY ? goalY - 34 : goalY + 34;
    }
    input.sprint = dGoal > 240;
  } else if (carrier && carrier.team === 'red') {
    tx = me.x; ty = me.y; // a teammate has it: hold shape
  } else {
    // Chase the ball.
    tx = ball.x; ty = ball.y;
    input.sprint = Math.hypot(ball.x - me.x, ball.y - me.y) > 200;
  }
  const dx = tx - me.x; const dy = ty - me.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d > 8) { input.dx = dx / d; input.dy = dy / d; }
  return input;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start) and
 * return the screen to draw over it and the best result to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, autopilot(state));
    return { screen: SCREEN_TITLE, best: 0 };
  }
  world.startMatch();
  if (name === 'play') {
    // Count only open-play seconds: a goal celebration in the window is played through,
    // and the captured frame is always open play, ball in motion, no banner up.
    let playSeconds = 0;
    for (let i = 0; i < 60 / STEP; i += 1) {
      world.step(STEP, autopilot(state));
      if (state.phase === 'play') playSeconds += STEP;
      if (playSeconds >= PLAY_SECONDS && state.phase === 'play') break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    // Prefer a red goal for the celebration shot: play on past any blue goal until red
    // scores (or the window runs out), then freeze mid-celebration.
    let gotRed = false;
    for (let i = 0; i < GOAL_LIMIT_SECONDS / STEP; i += 1) {
      const events = world.step(STEP, autopilot(state));
      if ((events & EVENT_GOAL) && state.goalTeam === 'red') { gotRed = true; break; }
    }
    if (!gotRed) {
      // The autopilot did not score in time: replay with a shorter route — put the red
      // forward on the ball near the box and let the same rules finish the move.
      world.startMatch();
      const fw = state.players[4];
      fw.x = PITCH.x + PITCH.width - 300; fw.y = PITCH.y + PITCH.height / 2 - 40;
      state.possession = 4; state.carrierTeam = 'red'; state.controlled = 4;
      for (let i = 0; i < GOAL_LIMIT_SECONDS / STEP; i += 1) {
        const events = world.step(STEP, autopilot(state));
        if (events & EVENT_GOAL) break;
      }
    }
    // Freeze mid-celebration, about a second after the goal.
    for (let i = 0; i < 1.0 / STEP; i += 1) world.step(STEP, autopilot(state));
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // end: play the whole match out with the autopilot.
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
    const events = world.step(STEP, autopilot(state));
    if (events & EVENT_FULLTIME) break;
  }
  if (state.phase !== 'over') {
    // Safety net: a match that somehow ran long still ends on the clock.
    state.clock = 0.05;
    world.step(STEP, autopilot(state));
  }
  return { screen: SCREEN_OVER, best: state.score.red > state.score.blue ? 1 : 0 };
}
