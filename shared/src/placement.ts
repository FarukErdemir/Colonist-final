import { buildBoard } from './board';
import type { Res } from './board';
import type { BuildKind, Game } from './types';

export type Placement = { vertices: string[]; edges: string[] };

export const COSTS: Record<BuildKind, Partial<Record<Res, number>>> = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 },
};

export const DEV_COST: Partial<Record<Res, number>> = { sheep: 1, wheat: 1, ore: 1 };

// Sunucunun kabul edecegi yerleri istemciye onceden gosterir; kaynak/parca
// yetersizse veya sira oyuncuda degilse null.
export function placementOptions(g: Game, pid: string, mode: BuildKind | null = null): Placement | null {
  if (g.phase === 'lobby' || g.phase === 'over') return null;
  const current = g.phase === 'setup' ? g.setupOrder[g.setupStep] : g.turnOrder[g.turn];
  if (current !== pid || g.mustMoveRobber || g.discards.length > 0) return null;

  const board = buildBoard(g.hexes);
  const free = (vid: string) => !g.vertices[vid] && !board.adjacent[vid].some((n) => g.vertices[n]);

  if (g.phase === 'setup') {
    if (g.setupAwaiting === 'settlement') {
      return { edges: [], vertices: board.vertices.filter((v) => free(v.id)).map((v) => v.id) };
    }
    const last = g.lastSetupVertex;
    return {
      edges: board.edges.filter((e) => !g.edges[e.id] && (e.a === last || e.b === last)).map((e) => e.id),
      vertices: [],
    };
  }

  if (!mode) return null;
  const p = g.players.find((x) => x.id === pid);
  if (!p) return null;
  const cost = COSTS[mode];
  const freeRoad = mode === 'road' && g.freeRoads > 0;
  if (!freeRoad && (Object.entries(cost) as [Res, number][]).some(([res, n]) => p.res[res] < n)) return null;

  const mine = Object.keys(g.vertices).filter((vid) => g.vertices[vid].owner === pid);

  if (mode === 'road') {
    if (Object.values(g.edges).filter((o) => o === pid).length >= 15) return null;
    return {
      edges: board.edges
        .filter((e) => {
          if (g.edges[e.id]) return false;
          if ([e.a, e.b].some((vid) => {
            const owner = g.vertices[vid]?.owner;
            return owner !== undefined && owner !== pid;
          })) return false;
          return [e.a, e.b].some(
            (vid) =>
              g.vertices[vid]?.owner === pid ||
              board.vertexById[vid].edges.some((other) => other !== e.id && g.edges[other] === pid),
          );
        })
        .map((e) => e.id),
      vertices: [],
    };
  }

  if (mode === 'settlement') {
    if (mine.filter((vid) => !g.vertices[vid].city).length >= 5) return null;
    return {
      edges: [],
      vertices: board.vertices
        .filter((v) => free(v.id) && board.vertexById[v.id].edges.some((eid) => g.edges[eid] === pid))
        .map((v) => v.id),
    };
  }

  if (mine.filter((vid) => g.vertices[vid].city).length >= 4) return null;
  return { edges: [], vertices: mine.filter((vid) => !g.vertices[vid].city) };
}
