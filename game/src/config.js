// Driftline Survey: every fixed number and name the game runs on lives here, so the world,
// the renderer and the balance all read the same facts. The sector, the ship and the roster
// of eight unsurveyed worlds are original to this game.

/** The sector is one wide star map; the camera shows a window of it at a time. */
export const WORLD = { width: 3200, height: 2400 };

/** Aurel, the star at the sector's heart: close flying scoops fuel, closer flying cooks. */
export const STAR = { name: 'Aurel', radius: 92, scoopRadius: 225, coronaRadius: 150 };

/** The survey ship DSV Driftline: how it thrusts, drifts, brakes and scans. */
export const SHIP = {
  radius: 13,
  thrust: 300,
  maxSpeed: 360,
  coastDrag: 0.16,
  brakeDrag: 3.4,
  scanMaxSpeed: 62,
};

/** Fuel is the resource every route spends; the mission clock is the other pressure. */
export const FUEL = { max: 100, start: 100, burnPerSecond: 2.1, scoopPerSecond: 7.5, brakePerSecond: 0.7 };
export const HULL = { max: 100, start: 100, rockHit: 9, heatPerSecond: 5 };
export const MISSION_SECONDS = 360;
export const SCAN_SECONDS = 2.6;
export const SURVEY_BONUS = 40;

/** Charting ranks, worst to best, by the data figure on the survey's tally. */
export const RANKS = [
  { min: 200, title: 'Master Cartographer' },
  { min: 160, title: 'Cartographer' },
  { min: 120, title: 'Pathfinder' },
  { min: 80, title: 'Surveyor' },
  { min: 40, title: 'Charting Cadet' },
  { min: 0, title: 'Drifter' },
];

/**
 * The eight worlds of the Aurel sector: name, kind, charting value, what a full scan finds
 * there, and the one surprise each hides. `special` is one of cache (fuel to take), pulse
 * (charts the whole sector's positions), beacon (a timed run to another world) or null.
 */
export const PLANET_ROSTER = [
  {
    name: 'Thaleia', type: 'ocean', radius: 54, data: 22, special: 'beacon', beaconTarget: 'Sorn',
    discovery: 'A drowned continent of arched cities; the tide answers a beacon still calling from Sorn.',
  },
  {
    name: 'Kharum', type: 'desert', radius: 47, data: 16, special: null,
    discovery: 'Glass dunes and a buried river of black sand, still flowing a metre a year toward the pole.',
  },
  {
    name: 'Ilex Verge', type: 'jungle', radius: 50, data: 18, special: null,
    discovery: 'Canopy seas a kilometre deep; something below the green is keeping time with the star.',
  },
  {
    name: 'Sorn', type: 'ice', radius: 44, data: 20, special: null,
    discovery: 'A frozen harbour: ships of ice locked mid-voyage, their lamps lit under the sheet.',
  },
  {
    name: 'Pythra', type: 'lava', radius: 46, data: 19, special: null,
    discovery: 'A young world sewing its crust shut with rivers of light; the seams glow for a hundred miles.',
  },
  {
    name: 'Ombrelle', type: 'gas', radius: 68, data: 15, special: 'cache',
    discovery: 'A banded giant wearing one thin ring; a skimmer cache rides its equator, fuel drums intact.',
  },
  {
    name: 'Cindervault', type: 'ruin', radius: 42, data: 26, special: 'pulse',
    discovery: 'A listening post of the First Cartographers; its dying pulse charts every world in the sector.',
  },
  {
    name: 'Prismere', type: 'crystal', radius: 45, data: 24, special: null,
    discovery: 'Crystal forests that ring like bells in the solar wind, each note a different year of the star.',
  },
];

/** How each kind of world is painted: base, shade and accent colours. */
export const PLANET_PAINT = {
  ocean: { base: '#2e6fb7', shade: '#173f6e', accent: '#9fd8ef', feature: '#eaf7ff' },
  desert: { base: '#c98d4b', shade: '#7d5225', accent: '#eec27f', feature: '#5e4020' },
  jungle: { base: '#3d8b4f', shade: '#1d4d2c', accent: '#8fd07a', feature: '#d8f3b0' },
  ice: { base: '#bcd9e8', shade: '#5f87a3', accent: '#eefaff', feature: '#7fb2cc' },
  lava: { base: '#4a3230', shade: '#241616', accent: '#ff7a33', feature: '#ffc46b' },
  gas: { base: '#c9a86a', shade: '#7d6438', accent: '#efe0b8', feature: '#a3834e' },
  ruin: { base: '#8a7f72', shade: '#463d33', accent: '#d8c9a8', feature: '#ffb347' },
  crystal: { base: '#7a5fb0', shade: '#3f2c66', accent: '#cdbcf5', feature: '#f0e8ff' },
};

export const BEST_KEY = 'driftline-survey-best';
export const STEP = 1 / 60;
