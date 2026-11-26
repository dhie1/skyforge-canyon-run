// Skyforge Canyon Run — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to fit
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, horizonY: 296 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Perspective strength for the pseudo-3D projection (world units to screen). */
export const FOCAL = 560;

/** How far ahead, in world units, the canyon is drawn. */
export const VIEW_DISTANCE = 1350;
export const SEGMENT_LENGTH = 45;

export const PLANE = {
  minAlt: 2.2,
  maxAlt: 38,
  lateralAccel: 150,
  maxLateralSpeed: 58,
  climbAccel: 80,
  maxClimbSpeed: 26,
  throttleUpRate: 0.7,
  throttleDownRate: 1.1,
  cruiseThrottle: 0.62,
  /** Seconds of invulnerability after a crash respawn or a storm hit. */
  invulnerable: 2.5,
};

/** Forward speed in world units per second at throttle 0 and 1. */
export const SPEED = { base: 45, perThrottle: 115 };

export const FUEL = {
  start: 100,
  drainBase: 0.22,
  drainPerThrottle: 0.85,
  ringBonus: 14,
};

export const HULL = {
  start: 100,
  wallDamage: 25,
  stormDamage: 15,
};

export const RING = {
  count: 12,
  radius: 6.5,
  points: 100,
  firstZ: 700,
  spacing: 780,
  sprintCount: 10,
  sprintPoints: 50,
  sprintTimeBonus: 3,
};

/** Total course length per mission, in world units. */
export const COURSE = { rings: 10200, sprint: 9200, storm: 10200 };
export const SPRINT_TIME_LIMIT = 150;
export const STORM_CELL_COUNT = 26;

/** The three missions on the title screen, in selection order (keys 1, 2, 3). */
export const MISSIONS = [
  {
    id: 'rings',
    name: 'Ring Run',
    tagline: 'Thread all 12 rings',
    desc: 'Fly through 12 glowing rings in order. Each ring is +100 pts and +fuel.',
    rings: 12,
    storms: 0,
    timeLimit: 0,
    course: COURSE.rings,
  },
  {
    id: 'sprint',
    name: 'Canyon Sprint',
    tagline: 'Race the clock',
    desc: 'Time trial to the finish arch. Rings add +3s. Score comes from time left.',
    rings: 10,
    storms: 0,
    timeLimit: SPRINT_TIME_LIMIT,
    course: COURSE.sprint,
  },
  {
    id: 'storm',
    name: 'Storm Ridge',
    tagline: 'Dodge the storm',
    desc: 'Dark storm cells guard the rings. Hull 100 — survive to the end.',
    rings: 12,
    storms: STORM_CELL_COUNT,
    timeLimit: 0,
    course: COURSE.storm,
  },
];

export const PALETTE = {
  backdrop: '#0d0f1e',
  skyTop: '#141c3f',
  skyMid: '#3a2a5e',
  skyHorizon: '#ff8f4d',
  sun: '#ffe9a8',
  sunGlow: 'rgba(255, 190, 90, 0.35)',
  cloud: 'rgba(255, 235, 220, 0.75)',
  cloudShadow: 'rgba(200, 160, 190, 0.5)',
  mesaFar: '#4a2f5e',
  mesaNear: '#5d3550',
  rockLight: '#b06a38',
  rock: '#8a4a2c',
  rockDark: '#5f2f1c',
  rockStrata: '#6e3a22',
  floorLight: '#c98d4e',
  floor: '#a86a35',
  floorDark: '#7d4a24',
  ringNext: '#ffd34d',
  ring: '#37f2ff',
  ringDim: '#2a7f92',
  ringMissed: '#5a5f6e',
  storm: '#241a3e',
  stormEdge: '#8a5cff',
  stormCore: '#120d24',
  jetBody: '#c8d4e2',
  jetDark: '#5a6b80',
  jetAccent: '#ff5a3c',
  jetCanopy: '#1c2f4a',
  flame: '#ff9a2a',
  flameCore: '#ffe9a8',
  hudPanel: 'rgba(8, 12, 28, 0.62)',
  hudBorder: 'rgba(90, 200, 255, 0.45)',
  text: '#eef4ff',
  muted: '#9fb2cc',
  amber: '#ffd34d',
  cyan: '#37f2ff',
  green: '#5cf2a0',
  red: '#ff5a5a',
  panel: 'rgba(10, 14, 32, 0.88)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'skyforge-canyon-run.best';
