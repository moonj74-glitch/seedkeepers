// New-game state construction (SKv40 section 8 field set).
import { isValidSeed, freshSeed } from './rng.js';

export const TUTORIAL_ACTIVE = ['first-cross', 'f1', 'plant-f1', 'f2'];
export const TUTORIAL_SEED = 1;

export function defaultSettings() {
  return { music: 60, effects: 80, text: 100, reducedMotion: false, colorblind: false, readAloud: false, gardenView: 'grid' };
}

export function hex32(randomBytes) {
  return Array.from(randomBytes(16), b => b.toString(16).padStart(2, '0')).join('');
}

// randomBytes(n) -> Uint8Array; seed/simulationId may be passed directly for tests.
export function newState({ randomBytes, seed, simulationId, profile } = {}) {
  const main = seed ?? freshSeed(randomBytes);
  if (!isValidSeed(main)) throw new RangeError('seed must be a nonzero uint32');
  const id = simulationId ?? hex32(randomBytes);
  if (!/^[0-9a-f]{32}$/.test(id)) throw new RangeError('simulationId must be Hex32');
  const req = status => ({ status, donated: 0, attempt: null, proof: null });
  return {
    registry: 1,
    simulationId: id,
    nextPlantId: 1,
    nextBatchId: 1,
    morning: 0,
    activeMs: 0,
    rng: { main, tutorial: TUTORIAL_SEED },
    tutorial: 'not-started',
    plots: Array(9).fill(null),
    plants: [],
    lots: [],
    pollen: [],
    waterUsed: 0,
    mulchAvailable: false,
    harvests: [0, 0, 0],
    unlocked: [true, false, false],
    requests: [req('available'), req('locked'), req('locked'), req('locked'), req('locked')],
    library: Array(9).fill(null),
    stories: [false, false, false],
    profile: profile ?? { labelPreset: 1, iconPreset: 1, settings: defaultSettings() },
    security: { kind: 'none' },
    favorites: [],
    goal: 'tutorial',
  };
}
