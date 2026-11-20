import { buildBoard, longestRoadHolder } from './board';
import { KNIGHT_BONUS_NEED, KNIGHT_BONUS_VP } from './settings';
import type { Game } from './types';

// Bina sayisi: sehir de 1 bina sayilir (ayar metnindeki kural).
export function buildingsOf(g: Game, pid: string): number {
  return Object.values(g.vertices).filter((b) => b.owner === pid).length;
}

// En fazla binaya sahip tek oyuncu; esitlikte kimse almaz.
export function mostBuildingsHolder(g: Game): string | undefined {
  const counts = g.players.map((p) => [p.id, buildingsOf(g, p.id)] as const);
  const best = Math.max(0, ...counts.map(([, n]) => n));
  if (best === 0) return undefined;
  const top = counts.filter(([, n]) => n === best);
  return top.length === 1 ? top[0][0] : undefined;
}

export function vpOf(g: Game, pid: string): number {
  let vp = 0;
  for (const b of Object.values(g.vertices)) {
    if (b.owner !== pid) continue;
    vp += b.city ? 2 : 1;
  }
  // Bonuslar kurulumda dagitilmaz; kurulum bitince VP tekrar hesaplanir.
  const bonus = g.phase === 'play' || g.phase === 'over';
  if (
    bonus &&
    g.settings.longestRoadVp > 0 &&
    longestRoadHolder(
      buildBoard(g.hexes),
      g.edges,
      g.vertices,
      g.players.map((p) => p.id),
    ) === pid
  ) {
    vp += g.settings.longestRoadVp;
  }
  if (bonus && g.settings.mostBuildings && mostBuildingsHolder(g) === pid) vp += g.settings.mostBuildingsVp;
  const p = g.players.find((x) => x.id === pid);
  if (bonus && g.settings.knightBonus && (p?.knights ?? 0) >= KNIGHT_BONUS_NEED) vp += KNIGHT_BONUS_VP;
  if (p) vp += p.dev.filter((c) => c === 'vp').length;
  return vp;
}
