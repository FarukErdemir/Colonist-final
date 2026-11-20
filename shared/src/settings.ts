import type { GameSettings } from './types';

export const DEFAULT_SETTINGS: GameSettings = {
  winVp: 10,
  discardThreshold: 7,
  longestRoadVp: 2,
  mostBuildings: false,
  mostBuildingsVp: 2,
  knightBonus: false,
};

// Haydut tasima karti: 2 kez oynayana +2 puan (ayar aciksa).
export const KNIGHT_BONUS_NEED = 2;
export const KNIGHT_BONUS_VP = 2;

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

// Gelen ayar yamasi guvenli araliga cekilir; tek dogrulama kapisi.
export function normalizeSettings(
  patch: Partial<GameSettings>,
  base: GameSettings = DEFAULT_SETTINGS,
): GameSettings {
  const merged = { ...base, ...patch };
  return {
    winVp: clampInt(merged.winVp, 1, 99, base.winVp),
    discardThreshold: clampInt(merged.discardThreshold, 1, 99, base.discardThreshold),
    longestRoadVp: clampInt(merged.longestRoadVp, 0, 20, base.longestRoadVp),
    mostBuildings: !!merged.mostBuildings,
    mostBuildingsVp: clampInt(merged.mostBuildingsVp, 1, 20, base.mostBuildingsVp),
    knightBonus: !!merged.knightBonus,
  };
}
