// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on screen size.
// The pitch sits between two crowd stands, so the whole match is readable at a glance.
export const FIELD = { width: 1280, height: 720 };

// The pitch rectangle, in logical pixels. Goals sit on its left and right edges.
export const PITCH = { x: 56, y: 108, width: 1168, height: 512 };
export const GOAL = { halfWidth: 52, depth: 26, crossbar: 1.0 }; // crossbar in ball-height units
export const BALL_RADIUS = 9;

/** Match length in seconds, and the early finish: first team to this many goals wins. */
export const MATCH = { duration: 120, firstTo: 3, goalPause: 2.6 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Player movement: base speed, sprint speed, and how fast stamina drains / recovers. */
export const PLAYER = {
  radius: 15,
  speed: 205,
  sprintSpeed: 285,
  carryPenalty: 0.8,
  accel: 1800,
  staminaDrain: 26,
  staminaRegen: 15,
  staminaLow: 25,
};

/** Ball physics: friction on the ground, air drag, gravity for lofted shots, bounce. */
export const BALL = {
  friction: 0.55,
  airDrag: 0.12,
  gravity: 5.2,
  passSpeed: 540,
  shotMin: 560,
  shotMax: 980,
  chargeTime: 0.8,
  pickupRadius: 20,
  stealTime: 0.28,
};

/** The two teams: home (red, player-controlled) attacks right; away (blue) attacks left. */
export const TEAMS = {
  red: { name: 'RED', short: 'RED', shirt: '#e63946', shorts: '#ffffff', sock: '#e63946', attack: 1 },
  blue: { name: 'BLU', short: 'BLU', shirt: '#2a6fd6', shorts: '#0d2b52', sock: '#2a6fd6', attack: -1 },
};

/** Five-a-side formations: [goalkeeper, defender, defender, midfielder, forward]. */
export const FORMATION = [
  { role: 'GK', fx: 0.04, fy: 0.5 },
  { role: 'DF', fx: 0.24, fy: 0.22 },
  { role: 'DF', fx: 0.24, fy: 0.78 },
  { role: 'MF', fx: 0.45, fy: 0.5 },
  { role: 'FW', fx: 0.62, fy: 0.5 },
];

export const PALETTE = {
  backdrop: '#0b1220',
  stand: '#131c33',
  standRoof: '#0a0f1e',
  grassA: '#3da33d',
  grassB: '#359235',
  line: '#f4f8f4',
  goalNet: '#e8eef2',
  scoreboard: '#0d1117',
  scoreboardEdge: '#f2c94c',
  text: '#f5f7fa',
  muted: '#aab4c4',
  gold: '#f2c94c',
  ball: '#ffffff',
  shadow: 'rgba(0,0,0,0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'riverside-cup.best';
