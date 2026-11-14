export type Res = 'wood' | 'brick' | 'sheep' | 'wheat' | 'ore';
export type HexRes = Res | 'desert';

export type HexDef = { q: number; r: number; res: HexRes; num: number | null };
export type Hex = HexDef & { id: string; cx: number; cy: number };
export type Vertex = { id: string; x: number; y: number; hexes: string[]; edges: string[] };
export type Edge = { id: string; a: string; b: string; hexes: string[] };
export type Port =
  | { edgeId: string; ratio: 2; res: Res }
  | { edgeId: string; ratio: 3 };

export type Board = {
  hexes: Hex[];
  vertices: Vertex[];
  edges: Edge[];
  hexVertices: Record<string, string[]>;
  hexById: Record<string, Hex>;
  vertexById: Record<string, Vertex>;
  edgeById: Record<string, Edge>;
  adjacent: Record<string, string[]>;
};

export const SIZE = 56;
export const RES_LIST: Res[] = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
export const NUMBERS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];
// 169 hucre: eski 37'lik alanin ~4.5 kati.
export const MAP_RADIUS = 7;
export const MIN_HEXES = 3;
export const MAX_HEXES = 169;

// Sabit standart tahta: 3-4-5-4-3 sıra, sabit sayı taşları.
const LAYOUT: [number, number, HexRes, number | null][] = [
  [0, -2, 'wood', 10], [1, -2, 'sheep', 2], [2, -2, 'wood', 9],
  [-1, -1, 'wheat', 12], [0, -1, 'brick', 6], [1, -1, 'sheep', 4], [2, -1, 'wheat', 10],
  [-2, 0, 'brick', 9], [-1, 0, 'wheat', 11], [0, 0, 'desert', null], [1, 0, 'wood', 3], [2, 0, 'ore', 8],
  [-2, 1, 'wood', 8], [-1, 1, 'ore', 3], [0, 1, 'wheat', 4], [1, 1, 'sheep', 5],
  [-2, 2, 'ore', 5], [-1, 2, 'brick', 2], [0, 2, 'sheep', 6],
];

// Köşeler 3 ondalığa yuvarlanır; komşu hex'lerin ortak köşeleri aynı anahtara düşsün.
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function hexId(q: number, r: number): string {
  return 'h' + q + ',' + r;
}

export function hexCenter(q: number, r: number): { cx: number; cy: number } {
  // Merkez yuvarlanmaz: yuvarlanırsa komşu hex'lerin ortak köşeleri ayrışır.
  return { cx: SIZE * Math.sqrt(3) * (q + r / 2), cy: SIZE * 1.5 * r };
}

export function hexCorners(cx: number, cy: number): { x: number; y: number }[] {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 30);
    return { x: r3(cx + SIZE * Math.cos(a)), y: r3(cy + SIZE * Math.sin(a)) };
  });
}

export function isValidNumber(n: unknown): n is number {
  return typeof n === 'number' && NUMBERS.includes(n);
}

export function isValidRes(res: unknown): res is HexRes {
  return res === 'desert' || RES_LIST.includes(res as Res);
}

export function inMap(q: number, r: number): boolean {
  return Number.isInteger(q) && Number.isInteger(r) && Math.abs(q) <= MAP_RADIUS && Math.abs(r) <= MAP_RADIUS && Math.abs(q + r) <= MAP_RADIUS;
}

export function toHex(d: HexDef): Hex {
  const { cx, cy } = hexCenter(d.q, d.r);
  return { id: hexId(d.q, d.r), q: d.q, r: d.r, res: d.res, num: d.num, cx, cy };
}

export function buildBoard(defs: HexDef[]): Board {
  const hexes = defs.map(toHex);
  const vertices: Vertex[] = [];
  const edges: Edge[] = [];
  const vertexByKey = new Map<string, Vertex>();
  const edgeByKey = new Map<string, Edge>();
  const hexVertices: Record<string, string[]> = {};

  for (const h of hexes) {
    const ids: string[] = [];
    for (const c of hexCorners(h.cx, h.cy)) {
      const key = c.x + ',' + c.y;
      let v = vertexByKey.get(key);
      if (!v) {
        v = { id: 'v' + key, x: c.x, y: c.y, hexes: [], edges: [] };
        vertexByKey.set(key, v);
        vertices.push(v);
      }
      if (!v.hexes.includes(h.id)) v.hexes.push(h.id);
      ids.push(v.id);
    }
    hexVertices[h.id] = ids;
    for (let i = 0; i < 6; i++) {
      const a = ids[i];
      const b = ids[(i + 1) % 6];
      const [va, vb] = a < b ? [a, b] : [b, a];
      const key = va + '~' + vb;
      let e = edgeByKey.get(key);
      if (!e) {
        e = { id: 'e:' + key, a: va, b: vb, hexes: [] };
        edgeByKey.set(key, e);
        edges.push(e);
      }
      if (!e.hexes.includes(h.id)) e.hexes.push(h.id);
    }
  }

  const vertexById = new Map(vertices.map((v) => [v.id, v]));
  for (const e of edges) {
    vertexById.get(e.a)!.edges.push(e.id);
    vertexById.get(e.b)!.edges.push(e.id);
  }

  const adjacent = Object.fromEntries(vertices.map((v) => [v.id, [] as string[]]));
  for (const e of edges) {
    adjacent[e.a].push(e.b);
    adjacent[e.b].push(e.a);
  }

  return {
    hexes,
    vertices,
    edges,
    hexVertices,
    hexById: Object.fromEntries(hexes.map((h) => [h.id, h])),
    vertexById: Object.fromEntries(vertices.map((v) => [v.id, v])),
    edgeById: Object.fromEntries(edges.map((e) => [e.id, e])),
    adjacent,
  };
}

// Izgara sınırındaki tüm hücreler: yeni hex yerleştirme adayları.
export const CANDIDATE_CELLS: { q: number; r: number }[] = [];
for (let q = -MAP_RADIUS; q <= MAP_RADIUS; q++) {
  for (let r = -MAP_RADIUS; r <= MAP_RADIUS; r++) {
    if (Math.abs(q + r) <= MAP_RADIUS) CANDIDATE_CELLS.push({ q, r });
  }
}

// Görünüm tüm ızgarayı kapsar; harita küçükken de pan/zoom sınırı sabit kalır.
export const BOARD_VIEW = (() => {
  const pts = CANDIDATE_CELLS.flatMap(({ q, r }) => {
    const { cx, cy } = hexCenter(q, r);
    return hexCorners(cx, cy);
  });
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    x: Math.min(...xs) - 46,
    y: Math.min(...ys) - 46,
    w: Math.max(...xs) - Math.min(...xs) + 92,
    h: Math.max(...ys) - Math.min(...ys) + 92,
  };
})();

export type ViewBox = { x: number; y: number; w: number; h: number };

// Haritayi sigdiran gorunum; bos haritada tum izgara gosterilir.
export function boardView(board: Board): ViewBox {
  if (board.vertices.length === 0) return BOARD_VIEW;
  const xs = board.vertices.map((v) => v.x);
  const ys = board.vertices.map((v) => v.y);
  return {
    x: Math.min(...xs) - 46,
    y: Math.min(...ys) - 46,
    w: Math.max(...xs) - Math.min(...xs) + 92,
    h: Math.max(...ys) - Math.min(...ys) + 92,
  };
}

const PORT_PATTERN: ({ ratio: 2; res: Res } | { ratio: 3 })[] = [
  { ratio: 2, res: 'wood' },
  { ratio: 3 },
  { ratio: 2, res: 'brick' },
  { ratio: 3 },
  { ratio: 2, res: 'sheep' },
  { ratio: 3 },
  { ratio: 2, res: 'wheat' },
  { ratio: 3 },
  { ratio: 2, res: 'ore' },
];

function shuffle<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Limanlar kiyi kenarlarina aciya gore dagitilir; komsu limanlar kose paylasmaz.
// rng verilirse konum ve turler de karistirilir (harita yapici "Rastgele").
export function makePorts(board: Board, rng?: () => number): Port[] {
  if (board.hexes.length === 0) return [];
  const cx = board.hexes.reduce((s, h) => s + h.cx, 0) / board.hexes.length;
  const cy = board.hexes.reduce((s, h) => s + h.cy, 0) / board.hexes.length;
  const coast = board.edges
    .filter((e) => e.hexes.length === 1)
    .map((e) => {
      const a = board.vertexById[e.a];
      const b = board.vertexById[e.b];
      let angle = Math.atan2((a.y + b.y) / 2 - cy, (a.x + b.x) / 2 - cx);
      if (angle < 0) angle += Math.PI * 2;
      return { id: e.id, a: e.a, b: e.b, angle };
    })
    .sort((p, q) => p.angle - q.angle);

  const used = new Set<string>();
  const chosen: typeof coast = [];
  const take = (c: (typeof coast)[number]) => {
    if (used.has(c.a) || used.has(c.b)) return false;
    chosen.push(c);
    used.add(c.a);
    used.add(c.b);
    return true;
  };

  const step = (Math.PI * 2) / 9;
  for (let i = 0; i < 9 && chosen.length < 9; i++) {
    const mid = i * step + step / 2;
    const options = coast.filter((c) => {
      const inSector = c.angle >= i * step && c.angle < (i + 1) * step;
      return inSector && !used.has(c.a) && !used.has(c.b);
    });
    if (!options.length) continue;
    const pick = rng
      ? options[Math.min(options.length - 1, Math.floor(rng() * options.length))]
      : options.reduce((best, c) => (Math.abs(c.angle - mid) < Math.abs(best.angle - mid) ? c : best));
    take(pick);
  }
  for (const c of coast) {
    if (chosen.length >= 9) break;
    take(c);
  }

  chosen.sort((p, q) => p.angle - q.angle);
  const patterns = rng ? shuffle([...PORT_PATTERN], rng) : PORT_PATTERN;
  return chosen.map((c, i): Port => {
    const pattern = patterns[i]!;
    return pattern.ratio === 2
      ? { edgeId: c.id, ratio: 2, res: pattern.res }
      : { edgeId: c.id, ratio: 3 };
  });
}

// Liman erisimi: kenarin iki kosesinden birinde oyuncunun binasi varsa en iyi oran.
export function portRatio(
  board: Board,
  ports: Port[],
  buildings: Record<string, { owner: string }>,
  pid: string,
  from: Res,
): 2 | 3 | 4 {
  let best: 2 | 3 | 4 = 4;
  for (const port of ports) {
    const e = board.edgeById[port.edgeId];
    if (!e) continue;
    if (buildings[e.a]?.owner !== pid && buildings[e.b]?.owner !== pid) continue;
    if (port.ratio === 2 && port.res === from) return 2;
    if (port.ratio === 3) best = 3;
  }
  return best;
}

export const DEFAULT_HEXES: Hex[] = LAYOUT.map(([q, r, res, num]) => toHex({ q, r, res, num }));

// Varsayılan tahta alias'ları: mevcut çağrılar ve testler bunları kullanır.
const DEFAULT_BOARD = buildBoard(DEFAULT_HEXES);
export const HEXES = DEFAULT_BOARD.hexes;
export const VERTICES = DEFAULT_BOARD.vertices;
export const EDGES = DEFAULT_BOARD.edges;
export const HEX_VERTICES = DEFAULT_BOARD.hexVertices;
export const HEX_BY_ID = DEFAULT_BOARD.hexById;
export const VERTEX_BY_ID = DEFAULT_BOARD.vertexById;
export const EDGE_BY_ID = DEFAULT_BOARD.edgeById;
export const ADJACENT = DEFAULT_BOARD.adjacent;

// En uzun yol: oyuncunun kenarlarından, rakibin binasında kesilen en uzun zincir (kenar sayısı).
export function longestRoad(
  board: Board,
  roads: Record<string, string>,
  buildings: Record<string, { owner: string }>,
  pid: string,
): number {
  const adj = new Map<string, { to: string; id: string }[]>();
  const link = (from: string, to: string, id: string) => {
    const list = adj.get(from);
    if (list) list.push({ to, id });
    else adj.set(from, [{ to, id }]);
  };
  for (const [id, owner] of Object.entries(roads)) {
    if (owner !== pid) continue;
    const e = board.edgeById[id];
    if (!e) continue;
    link(e.a, e.b, id);
    link(e.b, e.a, id);
  }
  const walk = (v: string, used: Set<string>): number => {
    let best = 0;
    for (const { to, id } of adj.get(v) ?? []) {
      if (used.has(id)) continue;
      const blocked = buildings[to] !== undefined && buildings[to].owner !== pid;
      used.add(id);
      best = Math.max(best, 1 + (blocked ? 0 : walk(to, used)));
      used.delete(id);
    }
    return best;
  };
  let best = 0;
  for (const v of adj.keys()) best = Math.max(best, walk(v, new Set()));
  return best;
}

// 5'ten kısa yol puan vermez; eşitlikte kart kimseye gitmez.
export function longestRoadHolder(
  board: Board,
  roads: Record<string, string>,
  buildings: Record<string, { owner: string }>,
  pids: string[],
): string | undefined {
  const lens = pids.map((pid) => [pid, longestRoad(board, roads, buildings, pid)] as const);
  const best = Math.max(0, ...lens.map(([, n]) => n));
  if (best < 5) return undefined;
  const top = lens.filter(([, n]) => n === best);
  return top.length === 1 ? top[0][0] : undefined;
}
