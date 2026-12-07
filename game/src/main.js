// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the AI pattern. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_PASS, EVENT_SAVE } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const cx = (clientX - rect.left) * scaleX;
    const cy = (clientY - rect.top) * scaleY;
    // Undo the renderer's letterbox transform to get logical coordinates.
    return {
      x: (cx - renderer.view.x) / renderer.view.scale,
      y: (cy - renderer.view.y) / renderer.view.scale,
    };
  });
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.startMatch();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.whistle(1);
    announce('Playing. Red versus Blue, first to 3 or 2 minutes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const won = world.state.score.red > world.state.score.blue;
    if (won && best === 0) {
      best = 1;
      saveBest(best);
    }
    audio.whistle(3);
    const s = world.state.score;
    announce(`Full time. Red ${s.red}, Blue ${s.blue}.`);
  }

  let pendingPass = false;

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM) audio.unlock();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_PASS) pendingPass = true;
  }

  function stepInput() {
    const dir = input.direction();
    const aim = input.aim();
    const pass = pendingPass;
    pendingPass = false;
    return {
      dx: dir.dx, dy: dir.dy,
      sprint: input.sprint(),
      pass,
      shootHeld: input.shootHeld(),
      shootReleased: input.takeShootReleased(),
      aimX: aim.x, aimY: aim.y,
    };
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { dx: 0, dy: 0, sprint: false, pass: false, shootHeld: false, shootReleased: false, aimX: 640, aimY: 364 });
      return;
    }
    const events = world.step(STEP, stepInput());
    if (events & EVENT_GOAL) {
      audio.cheer();
      const s = world.state.score;
      announce(`Goal! Red ${s.red}, Blue ${s.blue}.`);
    }
    if (events & EVENT_KICK) audio.kick(world.state.charge);
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_SAVE) announce('Saved by the keeper!');
    if (events & EVENT_FULLTIME) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions(input.takeActions());
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Riverside Cup. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
