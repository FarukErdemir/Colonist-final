import {
  COSTS,
  DEFAULT_SETTINGS,
  DEV_COST,
  HEXES,
  MAX_HEXES,
  MIN_HEXES,
  RES_LIST,
  buildBoard,
  hexCenter,
  hexId,
  inMap,
  isValidNumber,
  isValidRes,
  makePorts,
  normalizeSettings,
  portRatio,
  vpOf,
  type Board,
  type Building,
  type DevCard,
  type Game,
  type GameSettings,
  type Hex,
  type HexRes,
  type Player,
  type Port,
  type Res,
} from 'shared';

export { vpOf };

export class GameError extends Error {}

export const COLORS = ['#38bdf8', '#fb7185', '#fbbf24', '#a78bfa'];

// Rastgele harita icin standart 19'lu Catan dagilimi; buyuk haritada donguyle cogaltilir.
const RANDOM_RES_POOL: HexRes[] = [
  ...Array<HexRes>(4).fill('wood'),
  ...Array<HexRes>(4).fill('sheep'),
  ...Array<HexRes>(4).fill('wheat'),
  ...Array<HexRes>(3).fill('brick'),
  ...Array<HexRes>(3).fill('ore'),
  'desert',
];
const RANDOM_NUM_POOL = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];

function emptyRes(): Record<Res, number> {
  return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
}

function fullBank(): Record<Res, number> {
  return { wood: 19, brick: 19, sheep: 19, wheat: 19, ore: 19 };
}

function mapCopy(hexes: Hex[]): Hex[] {
  return hexes.map((h) => ({ ...h }));
}

// 25 kart: 14 sovalye, 2 yol insasi, 2 bol kazanc, 2 tekel, 5 zafer puani.
function freshDeck(rng: () => number = Math.random): DevCard[] {
  const deck: DevCard[] = [
    ...Array(14).fill('knight'),
    ...Array(2).fill('road'),
    ...Array(2).fill('plenty'),
    ...Array(2).fill('monopoly'),
    ...Array(5).fill('vp'),
  ];
  return shuffle(deck, rng);
}

function boardOf(g: Game): Board {
  return buildBoard(g.hexes);
}

function guardLobbyEdit(g: Game, pid: string): void {
  if (g.phase !== 'lobby') throw new GameError('Harita sadece lobide duzenlenir');
  player(g, pid);
}

// Haydut her zaman bir cölün üstünde durur; cöl yoksa ilk hex.
function syncRobber(g: Game): void {
  const desert = g.hexes.find((h) => h.res === 'desert');
  if (desert) g.robber = desert.id;
  else if (!g.hexes.some((h) => h.id === g.robber)) g.robber = g.hexes[0]?.id ?? '';
}

function validateMap(hexes: Hex[]): void {
  if (hexes.length < MIN_HEXES || hexes.length > MAX_HEXES) {
    throw new GameError('Harita gecersiz: ' + MIN_HEXES + '-' + MAX_HEXES + ' hex olmali');
  }
  const ids = new Set<string>();
  for (const h of hexes) {
    if (ids.has(h.id)) throw new GameError('Harita gecersiz: ayni kare iki kez');
    ids.add(h.id);
    if (!inMap(h.q, h.r) || h.id !== hexId(h.q, h.r)) throw new GameError('Harita gecersiz: kare siniri');
    if (!isValidRes(h.res)) throw new GameError('Harita gecersiz: kaynak');
    if (h.res === 'desert' ? h.num !== null : !isValidNumber(h.num)) {
      throw new GameError('Harita gecersiz: sayi');
    }
  }
  // Ada tek parca olmak zorunda degil: kopuk adalar serbest.
}

// Limanlar kiyi kenarinda durur; harita degisince gecersizler duser.
// Kose paylasimi serbest: harita yapicida istenen kadar liman konabilir.
function prunePorts(g: Game): void {
  const board = buildBoard(g.hexes);
  g.ports = g.ports.filter((p) => {
    const e = board.edgeById[p.edgeId];
    return !!e && e.hexes.length === 1;
  });
}

function validatePorts(hexes: Hex[], ports: Port[]): void {
  const board = buildBoard(hexes);
  const edgeIds = new Set<string>();
  for (const p of ports) {
    const e = board.edgeById[p.edgeId];
    if (!e || e.hexes.length !== 1) throw new GameError('Liman kiyi kenarinda olmali');
    if (edgeIds.has(p.edgeId)) throw new GameError('Ayni kenarda iki liman');
    edgeIds.add(p.edgeId);
    if (p.ratio === 2) {
      if (!RES_LIST.includes(p.res)) throw new GameError('Gecersiz liman kaynagi');
    } else if (p.ratio !== 3) {
      throw new GameError('Gecersiz liman orani');
    }
  }
}

function log(g: Game, text: string, pid?: string, chat = false): void {
  g.log.push({ text, ...(pid ? { pid } : {}), ...(chat ? { chat: true } : {}) });
  if (g.log.length > 40) g.log.splice(0, g.log.length - 40);
}

function player(g: Game, pid: string): Player {
  const p = g.players.find((x) => x.id === pid);
  if (!p) throw new GameError('Oyuncu bulunamadi');
  return p;
}

function has(p: Player, cost: Partial<Record<Res, number>>): boolean {
  return (Object.entries(cost) as [Res, number][]).every(([r, n]) => p.res[r] >= n);
}

function pay(g: Game, p: Player, cost: Partial<Record<Res, number>>): void {
  for (const [r, n] of Object.entries(cost) as [Res, number][]) {
    p.res[r] -= n;
    g.bank[r] += n;
  }
}

function guardPlay(g: Game, pid: string): void {
  if (g.phase !== 'play') throw new GameError('Oyun baslamadi');
  if (activeId(g) !== pid) throw new GameError('Sıra sende değil');
  if (g.discards.length) throw new GameError('Once 7 icin kaynak atilmali');
  if (g.mustMoveRobber) throw new GameError('Once haydudu oynat');
}

function checkWin(g: Game, pid: string): void {
  if (vpOf(g, pid) < g.settings.winVp) return;
  g.phase = 'over';
  g.winner = pid;
  log(g, `${player(g, pid).name} kazandi!`, pid);
}

export function newGame(
  players: { id: string; name: string }[],
  hexes: Hex[] = HEXES,
  ports?: Port[],
  settings: GameSettings = DEFAULT_SETTINGS,
): Game {
  const ps: Player[] = players.map((p, i) => ({
    id: p.id,
    name: p.name,
    color: COLORS[i],
    res: emptyRes(),
    dev: [],
    knights: 0,
  }));
  const ids = players.map((p) => p.id);
  const hs = mapCopy(hexes);
  return {
    phase: 'setup',
    players: ps,
    settings: normalizeSettings(settings),
    turnOrder: ids,
    turn: 0,
    setupOrder: [...ids, ...[...ids].reverse()],
    setupStep: 0,
    setupAwaiting: 'settlement',
    dice: null,
    mustMoveRobber: false,
    discards: [],
    offer: null,
    hexes: hs,
    ports: ports ? ports.map((p) => ({ ...p })) : makePorts(buildBoard(hs)),
    robber: (hs.find((h) => h.res === 'desert') ?? hs[0])?.id ?? '',
    bank: fullBank(),
    deck: freshDeck(),
    freeRoads: 0,
    vertices: {},
    edges: {},
    log: [{ text: 'Oyun basladi. Yerlesimlerinizi kurun.' }],
  };
}

export function emptyLobby(): Game {
  return {
    phase: 'lobby',
    players: [],
    settings: normalizeSettings({}),
    turnOrder: [],
    turn: 0,
    setupOrder: [],
    setupStep: 0,
    setupAwaiting: 'settlement',
    dice: null,
    mustMoveRobber: false,
    discards: [],
    offer: null,
    hexes: mapCopy(HEXES),
    ports: makePorts(buildBoard(HEXES)),
    robber: (HEXES.find((h) => h.res === 'desert') ?? HEXES[0]).id,
    bank: fullBank(),
    deck: [],
    freeRoads: 0,
    vertices: {},
    edges: {},
    log: [{ text: 'Oda kuruldu.' }],
  };
}

export function addPlayer(g: Game, id: string, name: string): void {
  if (g.phase !== 'lobby') throw new GameError('Oyun basladi, katilamazsin');
  if (g.players.length >= 4) throw new GameError('Oda dolu (4 oyuncu)');
  const trimmed = String(name ?? '').trim().slice(0, 16);
  const color = COLORS.find((c) => !g.players.some((p) => p.color === c)) ?? COLORS[0];
  g.players.push({ id, name: trimmed || 'Oyuncu', color, res: emptyRes(), dev: [], knights: 0 });
}

export function startGame(g: Game): Game {
  if (g.phase !== 'lobby') throw new GameError('Zaten basladi');
  if (g.players.length < 2) throw new GameError('En az 2 oyuncu gerekli');
  validateMap(g.hexes);
  validatePorts(g.hexes, g.ports);
  return newGame(g.players.map((p) => ({ id: p.id, name: p.name })), g.hexes, g.ports, g.settings);
}

export function activeId(g: Game): string | undefined {
  return g.phase === 'setup' ? g.setupOrder[g.setupStep] : g.turnOrder[g.turn];
}

export function handSize(p: Player): number {
  return RES_LIST.reduce((n, r) => n + p.res[r], 0);
}

export function placeSettlement(g: Game, pid: string, vid: string): void {
  const board = boardOf(g);
  if (!board.vertexById[vid]) throw new GameError('Gecersiz kose');
  const setup = g.phase === 'setup';
  if (setup) {
    if (activeId(g) !== pid) throw new GameError('Sıra sende değil');
    if (g.setupAwaiting !== 'settlement') throw new GameError('Once yol kur');
  } else {
    guardPlay(g, pid);
  }
  if (g.vertices[vid]) throw new GameError('Bu kosede bina var');
  if (board.adjacent[vid].some((n) => g.vertices[n])) throw new GameError('Komsu kosede bina var (mesafe kurali)');
  if (Object.values(g.vertices).filter((b) => b.owner === pid && !b.city).length >= 5)
    throw new GameError('Yerlesim parcasi kalmadi');

  const v = board.vertexById[vid];
  const p = player(g, pid);
  if (!setup) {
    if (!v.edges.some((eid) => g.edges[eid] === pid)) throw new GameError('Yerlesim kendi yoluna komsu olmali');
    if (!has(p, COSTS.settlement)) throw new GameError('Yerlesim icin kaynak yetersiz');
    pay(g, p, COSTS.settlement);
  }

  g.vertices[vid] = { owner: pid, city: false };
  log(g, `${p.name} yerlesim kurdu.`, p.id);

  if (setup) {
    g.setupAwaiting = 'road';
    g.lastSetupVertex = vid;
    // Her kurulum yerlesiminde col olmayan komsu hex basina 1 kaynak (bankada varsa).
    for (const hid of v.hexes) {
      const hex = board.hexById[hid];
      if (hex.res !== 'desert' && g.bank[hex.res] > 0) {
        g.bank[hex.res] -= 1;
        p.res[hex.res] += 1;
      }
    }
    return;
  }
  checkWin(g, pid);
}

export function placeRoad(g: Game, pid: string, eid: string): void {
  const board = boardOf(g);
  if (!board.edgeById[eid]) throw new GameError('Gecersiz kenar');
  const setup = g.phase === 'setup';
  if (setup) {
    if (activeId(g) !== pid) throw new GameError('Sıra sende değil');
    if (g.setupAwaiting !== 'road') throw new GameError('Once yerlesim kur');
  } else {
    guardPlay(g, pid);
  }
  if (g.edges[eid]) throw new GameError('Bu kenarda zaten yol var');
  if (Object.values(g.edges).filter((owner) => owner === pid).length >= 15)
    throw new GameError('Yol parcasi kalmadi');

  const edge = board.edgeById[eid];
  const p = player(g, pid);
  if (setup) {
    if (edge.a !== g.lastSetupVertex && edge.b !== g.lastSetupVertex) {
      throw new GameError('Yol yeni yerlesime komsu olmali');
    }
    g.edges[eid] = pid;
    g.setupAwaiting = 'settlement';
    g.setupStep += 1;
    if (g.setupStep >= g.players.length * 2) {
      g.phase = 'play';
      g.turn = 0;
      log(g, 'Kurulum bitti. Oyun basliyor!');
    }
    return;
  }

  for (const end of [edge.a, edge.b]) {
    const b = g.vertices[end];
    if (b && b.owner !== pid) throw new GameError('Rakip binanin oldugu koseden yol gecemez');
  }
  const connected = [edge.a, edge.b].some((end) => {
    const b: Building | undefined = g.vertices[end];
    if (b && b.owner === pid) return true;
    return board.vertexById[end].edges.some((other) => other !== eid && g.edges[other] === pid);
  });
  if (!connected) throw new GameError('Yol kendi yoluna/yerlesimine baglanmali');
  if (g.freeRoads > 0) {
    g.freeRoads -= 1;
  } else {
    if (!has(p, COSTS.road)) throw new GameError('Yol icin kaynak yetersiz');
    pay(g, p, COSTS.road);
  }
  g.edges[eid] = pid;
  log(g, `${p.name} yol kurdu.`, p.id);
  checkWin(g, pid);
}

export function buildCity(g: Game, pid: string, vid: string): void {
  if (!boardOf(g).vertexById[vid]) throw new GameError('Gecersiz kose');
  guardPlay(g, pid);
  const b = g.vertices[vid];
  if (!b || b.owner !== pid) throw new GameError('Sadece kendi yerlesimini sehre cevirebilirsin');
  if (b.city) throw new GameError('Zaten sehir');
  if (Object.values(g.vertices).filter((x) => x.owner === pid && x.city).length >= 4)
    throw new GameError('Sehir parcasi kalmadi');
  const p = player(g, pid);
  if (!has(p, COSTS.city)) throw new GameError('Sehir icin kaynak yetersiz');
  pay(g, p, COSTS.city);
  b.city = true;
  log(g, `${p.name} sehir yapti.`, p.id);
  checkWin(g, pid);
}

export function build(g: Game, pid: string, kind: 'road' | 'settlement' | 'city', id: string): void {
  if (kind === 'road') return placeRoad(g, pid, id);
  if (kind === 'settlement') return placeSettlement(g, pid, id);
  if (kind === 'city') return buildCity(g, pid, id);
  throw new GameError('Gecersiz insa turu');
}

export function buyDev(g: Game, pid: string): void {
  guardPlay(g, pid);
  if (g.deck.length === 0) throw new GameError('Guc karti destesi bitti');
  const p = player(g, pid);
  if (!has(p, DEV_COST)) throw new GameError('Guc karti icin kaynak yetersiz');
  pay(g, p, DEV_COST);
  p.dev.push(g.deck.pop()!);
  log(g, `${p.name} guc karti aldi.`, p.id);
  checkWin(g, pid);
}

export function playDev(g: Game, pid: string, card: DevCard, res?: Res): void {
  guardPlay(g, pid);
  const p = player(g, pid);
  const i = p.dev.indexOf(card);
  if (i < 0) throw new GameError('Bu kart elinde yok');
  if (card === 'vp') throw new GameError('Zafer puani karti otomatik sayilir');
  if (card === 'plenty' || card === 'monopoly') {
    if (!res || !RES_LIST.includes(res)) throw new GameError('Gecersiz kaynak');
  }
  if (card === 'plenty' && g.bank[res!] <= 0) throw new GameError('Bankada bu kaynaktan yok');
  p.dev.splice(i, 1);

  if (card === 'knight') {
    p.knights += 1;
    g.mustMoveRobber = true;
    log(g, `${p.name} sovalyeyi oynadi.`, p.id);
    checkWin(g, pid);
    return;
  }
  if (card === 'road') {
    g.freeRoads += 2;
    log(g, `${p.name} yol insasi oynadi (2 ucretsiz yol).`, p.id);
    return;
  }
  if (card === 'plenty') {
    const take = Math.min(2, g.bank[res!]);
    g.bank[res!] -= take;
    p.res[res!] += take;
    log(g, `${p.name} bol kazancla ${take} ${res} aldi.`, p.id);
    return;
  }
  let total = 0;
  for (const other of g.players) {
    if (other.id === pid) continue;
    total += other.res[res!];
    other.res[res!] = 0;
  }
  p.res[res!] += total;
  log(g, `${p.name} tekel oynadi: ${total} ${res} aldi.`, p.id);
}

export function roll(g: Game, pid: string, rng: () => number = Math.random): void {
  guardPlay(g, pid);
  if (g.dice) throw new GameError('Bu tur zaten zar atildi');

  const d1 = 1 + Math.floor(rng() * 6);
  const d2 = 1 + Math.floor(rng() * 6);
  const total = d1 + d2;
  g.dice = [d1, d2];

  if (total === 7) {
    for (const p of g.players) {
      const n = handSize(p);
      if (n > g.settings.discardThreshold) g.discards.push({ pid: p.id, count: Math.floor(n / 2) });
    }
    g.mustMoveRobber = true;
    log(g, '7 atildi! Kaynak atilmali ve haydut oynatilmali.', pid);
    return;
  }

  const board = boardOf(g);
  const gains = new Map<string, Partial<Record<Res, number>>>();
  for (const hex of g.hexes) {
    if (hex.num !== total || hex.id === g.robber || hex.res === 'desert') continue;
    for (const vid of board.hexVertices[hex.id]) {
      const b = g.vertices[vid];
      if (!b) continue;
      // kisa yol: banka biterse pro-rata yok, kalan kadar verilir
      const take = Math.min(b.city ? 2 : 1, g.bank[hex.res]);
      g.bank[hex.res] -= take;
      player(g, b.owner).res[hex.res] += take;
      if (take <= 0) continue;
      const got = gains.get(b.owner) ?? {};
      got[hex.res] = (got[hex.res] ?? 0) + take;
      gains.set(b.owner, got);
    }
  }
  log(g, `${player(g, pid).name} ${d1}+${d2}=${total} atti.`, pid);
  for (const [owner, got] of gains) {
    const parts = (Object.entries(got) as [Res, number][]).map(([r, n]) => `+${n} ${r}`);
    log(g, `${player(g, owner).name}: ${parts.join(', ')} aldi.`, owner);
  }
}

export function moveRobber(
  g: Game,
  pid: string,
  hexId: string,
  victimId?: string,
  rng: () => number = Math.random,
): void {
  if (g.phase !== 'play') throw new GameError('Oyun baslamadi');
  if (activeId(g) !== pid) throw new GameError('Sıra sende değil');
  if (g.discards.length) throw new GameError('Once kaynak atilmali');
  if (!g.mustMoveRobber) throw new GameError('Haydut hamlesi gerekmiyor');
  const board = boardOf(g);
  if (!board.hexById[hexId]) throw new GameError('Gecersiz kare');
  if (hexId === g.robber) throw new GameError('Haydut zaten orada');

  const candidates = g.players.filter(
    (p) => p.id !== pid && handSize(p) > 0 && board.hexVertices[hexId].some((vid) => g.vertices[vid]?.owner === p.id),
  );
  if (victimId && !candidates.some((p) => p.id === victimId)) throw new GameError('Gecersiz kurban');
  if (!victimId && candidates.length > 1) throw new GameError('Kurban sec');

  const victim = victimId ? candidates.find((p) => p.id === victimId) : candidates[0];
  g.robber = hexId;
  g.mustMoveRobber = false;
  const p = player(g, pid);
  log(g, `${p.name} haydudu tasidi.`, p.id);
  if (!victim) return;

  const options = RES_LIST.filter((r) => victim.res[r] > 0);
  const pick = options[Math.min(options.length - 1, Math.floor(rng() * options.length))];
  victim.res[pick] -= 1;
  p.res[pick] += 1;
  log(g, `${p.name}, ${victim.name} oyuncusundan 1 kaynak caldi.`, p.id);
}

export function discard(g: Game, pid: string, res: Res): void {
  if (!RES_LIST.includes(res)) throw new GameError('Gecersiz kaynak');
  const pending = g.discards.find((d) => d.pid === pid);
  if (!pending) throw new GameError('Atma sirasi degil');
  const p = player(g, pid);
  if (p.res[res] <= 0) throw new GameError('Bu kaynagin yok');
  p.res[res] -= 1;
  g.bank[res] += 1;
  pending.count -= 1;
  if (pending.count <= 0) g.discards = g.discards.filter((d) => d !== pending);
  log(g, `${p.name} 1 ${res} atti.`, p.id);
}

export function trade(g: Game, pid: string, from: Res, to: Res): void {
  guardPlay(g, pid);
  if (!RES_LIST.includes(from) || !RES_LIST.includes(to)) throw new GameError('Gecersiz kaynak');
  if (from === to) throw new GameError('Ayni kaynak takas edilemez');
  const p = player(g, pid);
  const ratio = portRatio(boardOf(g), g.ports, g.vertices, pid, from);
  if (p.res[from] < ratio) throw new GameError(`Banka takasi ${ratio}:1`);
  if (g.bank[to] <= 0) throw new GameError('Bankada bu kaynaktan yok');
  p.res[from] -= ratio;
  g.bank[from] += ratio;
  g.bank[to] -= 1;
  p.res[to] += 1;
  log(g, `${p.name} ${ratio} ${from} -> 1 ${to} takasi yapti.`, p.id);
}

export function createOffer(g: Game, pid: string, give: Res, giveAmt: number, want: Res, wantAmt: number): void {
  if (g.phase !== 'play') throw new GameError('Takas icin oyun baslamali');
  if (g.offer) throw new GameError('Zaten acik bir teklif var');
  if (!RES_LIST.includes(give) || !RES_LIST.includes(want)) throw new GameError('Gecersiz kaynak');
  if (give === want) throw new GameError('Ayni kaynak takas edilemez');
  if (!Number.isInteger(giveAmt) || !Number.isInteger(wantAmt) || giveAmt < 1 || wantAmt < 1) {
    throw new GameError('Miktar en az 1 olmali');
  }
  const p = player(g, pid);
  if (p.res[give] < giveAmt) throw new GameError('Teklif icin yeterli kaynak yok');
  g.offer = { from: pid, give, giveAmt, want, wantAmt, accepts: [] };
  log(g, `${p.name} teklif sundu: ${giveAmt} ${give} -> ${wantAmt} ${want}.`, pid);
}

export function cancelOffer(g: Game, pid: string): void {
  const o = g.offer;
  if (!o) throw new GameError('Acik teklif yok');
  if (o.from !== pid) throw new GameError('Sadece teklif sahibi iptal edebilir');
  g.offer = null;
  log(g, `${player(g, pid).name} teklifini iptal etti.`, pid);
}

export function acceptOffer(g: Game, pid: string): void {
  const o = g.offer;
  if (!o) throw new GameError('Acik teklif yok');
  if (o.from === pid) throw new GameError('Kendi teklifini kabul edemezsin');
  if (o.accepts.includes(pid)) throw new GameError('Zaten kabul ettin');
  const p = player(g, pid);
  if (p.res[o.want] < o.wantAmt) throw new GameError('Teklif icin yeterli kaynak yok');
  o.accepts.push(pid);
  log(g, `${p.name} teklifi kabul etti.`, pid);
}

export function pickOffer(g: Game, pid: string, takerId: string): void {
  const o = g.offer;
  if (!o) throw new GameError('Acik teklif yok');
  if (o.from !== pid) throw new GameError('Sadece teklif sahibi kabul edeni secebilir');
  if (!o.accepts.includes(takerId)) throw new GameError('Bu oyuncu teklifi kabul etmedi');
  const a = player(g, o.from);
  const b = player(g, takerId);
  if (a.res[o.give] < o.giveAmt) throw new GameError('Teklif sahibinin kaynagi yetersiz');
  if (b.res[o.want] < o.wantAmt) throw new GameError('Karsi tarafin kaynagi yetersiz');
  a.res[o.give] -= o.giveAmt;
  b.res[o.want] -= o.wantAmt;
  a.res[o.want] += o.wantAmt;
  b.res[o.give] += o.giveAmt;
  g.offer = null;
  log(g, `${a.name} ve ${b.name} takas yapti: ${o.giveAmt} ${o.give} <-> ${o.wantAmt} ${o.want}.`, o.from);
}

export function endTurn(g: Game, pid: string): void {
  guardPlay(g, pid);
  if (!g.dice) throw new GameError('Once zar at');
  g.dice = null;
  g.freeRoads = 0;
  g.turn = (g.turn + 1) % g.players.length;
  const nextId = activeId(g)!;
  log(g, `Sıra: ${player(g, nextId).name}`, nextId);
}

export function chat(g: Game, pid: string, text: string): void {
  const body = text.trim().slice(0, 200);
  if (!body) return;
  log(g, `${player(g, pid).name}: ${body}`, pid, true);
}

export type MapBrush = { kind: 'res'; res: HexRes } | { kind: 'num'; num: number };

export function addHex(g: Game, pid: string, q: number, r: number, res: HexRes, num?: number | null): void {
  guardLobbyEdit(g, pid);
  if (!inMap(q, r)) throw new GameError('Harita alanina sigmaz');
  if (g.hexes.some((h) => h.q === q && h.r === r)) throw new GameError('Bu kare dolu');
  if (g.hexes.length >= MAX_HEXES) throw new GameError('Harita dolu (' + MAX_HEXES + ' hex)');
  if (!isValidRes(res)) throw new GameError('Gecersiz kaynak');
  const value = res === 'desert' ? null : num ?? 8;
  if (value !== null && !isValidNumber(value)) throw new GameError('Gecersiz sayi');
  const { cx, cy } = hexCenter(q, r);
  g.hexes.push({ id: hexId(q, r), q, r, res, num: value, cx, cy });
  syncRobber(g);
  prunePorts(g);
}

export function paintHex(g: Game, pid: string, hexIdToPaint: string, brush: MapBrush): void {
  guardLobbyEdit(g, pid);
  const h = g.hexes.find((x) => x.id === hexIdToPaint);
  if (!h) throw new GameError('Gecersiz kare');
  if (brush.kind === 'res') {
    if (!isValidRes(brush.res)) throw new GameError('Gecersiz kaynak');
    h.res = brush.res;
    if (h.res === 'desert') h.num = null;
    else if (!isValidNumber(h.num)) h.num = 8;
  } else {
    if (!isValidNumber(brush.num)) throw new GameError('Gecersiz sayi');
    if (h.res === 'desert') throw new GameError('Cole sayi konmaz');
    h.num = brush.num;
  }
  syncRobber(g);
}

export function removeHex(g: Game, pid: string, hexIdToRemove: string): void {
  guardLobbyEdit(g, pid);
  const i = g.hexes.findIndex((h) => h.id === hexIdToRemove);
  if (i < 0) throw new GameError('Gecersiz kare');
  g.hexes.splice(i, 1);
  syncRobber(g);
  prunePorts(g);
}


export type PortBrush = { ratio: 2; res: Res } | { ratio: 3 };

export function addPort(g: Game, pid: string, edgeId: string, brush: PortBrush): void {
  guardLobbyEdit(g, pid);
  const board = buildBoard(g.hexes);
  const edge = board.edgeById[edgeId];
  if (!edge) throw new GameError('Gecersiz kenar');
  if (edge.hexes.length !== 1) throw new GameError('Liman sadece kiyi kenarina konur');
  if (g.ports.some((p) => p.edgeId === edgeId)) throw new GameError('Bu kenarda liman var');
  if (brush.ratio === 2) {
    if (!RES_LIST.includes(brush.res)) throw new GameError('Gecersiz liman kaynagi');
    g.ports.push({ edgeId, ratio: 2, res: brush.res });
  } else {
    g.ports.push({ edgeId, ratio: 3 });
  }
  log(g, `${player(g, pid).name} liman ekledi.`, pid);
}

export function removePort(g: Game, pid: string, edgeId: string): void {
  guardLobbyEdit(g, pid);
  const i = g.ports.findIndex((p) => p.edgeId === edgeId);
  if (i < 0) throw new GameError('Bu kenarda liman yok');
  g.ports.splice(i, 1);
  log(g, `${player(g, pid).name} liman kaldirdi.`, pid);
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Mevcut renkleri yalnizca yer degistirmez: standart havuzdan yeni renkler uretir.
// Limanlar da rastgele yeniden uretilir.
export function randomizeMap(g: Game, pid: string, rng: () => number = Math.random): void {
  guardLobbyEdit(g, pid);
  const resPool = Array.from(
    { length: g.hexes.length },
    (_, i) => RANDOM_RES_POOL[i % RANDOM_RES_POOL.length]!,
  );
  shuffle(resPool, rng);
  const desertCount = resPool.filter((r) => r === 'desert').length;
  const numPool = Array.from(
    { length: g.hexes.length - desertCount },
    (_, i) => RANDOM_NUM_POOL[i % RANDOM_NUM_POOL.length]!,
  );
  shuffle(numPool, rng);
  let ni = 0;
  for (let i = 0; i < g.hexes.length; i++) {
    const h = g.hexes[i]!;
    h.res = resPool[i]!;
    h.num = h.res === 'desert' ? null : numPool[ni++]!;
  }
  g.ports = makePorts(buildBoard(g.hexes), rng);
  syncRobber(g);
}

export function resetMap(g: Game, pid: string): void {
  guardLobbyEdit(g, pid);
  g.hexes = mapCopy(HEXES);
  g.ports = makePorts(buildBoard(g.hexes));
  syncRobber(g);
}

export function updateSettings(g: Game, pid: string, patch: Partial<GameSettings>): void {
  guardLobbyEdit(g, pid);
  g.settings = normalizeSettings(patch, g.settings);
}

export function restart(g: Game): Game {
  return newGame(g.players.map((p) => ({ id: p.id, name: p.name })), g.hexes, g.ports, g.settings);
}

export function toLobby(g: Game): Game {
  const lobby = emptyLobby();
  lobby.settings = normalizeSettings(g.settings);
  lobby.hexes = mapCopy(g.hexes);
  lobby.ports = g.ports.map((p) => ({ ...p }));
  prunePorts(lobby);
  syncRobber(lobby);
  log(lobby, 'Oyun menuye alindi; herkes yeniden katilmali.');
  return lobby;
}

export function kick(g: Game, pid: string, targetId: string): void {
  const kicker = player(g, pid);
  const target = player(g, targetId);
  if (pid === targetId) throw new GameError('Kendini atamazsin');
  if (g.phase !== 'lobby' && g.phase !== 'setup' && g.phase !== 'play') throw new GameError('Oyun bitti');

  if (g.phase === 'lobby') {
    g.players = g.players.filter((p) => p.id !== targetId);
    log(g, `${kicker.name} ${target.name} oyuncusunu odadan atti.`);
    return;
  }

  for (const [vid, b] of Object.entries(g.vertices)) {
    if (b.owner === targetId) delete g.vertices[vid];
  }
  for (const [eid, owner] of Object.entries(g.edges)) {
    if (owner === targetId) delete g.edges[eid];
  }
  if (g.offer) {
    if (g.offer.from === targetId) g.offer = null;
    else g.offer.accepts = g.offer.accepts.filter((id) => id !== targetId);
  }
  g.discards = g.discards.filter((d) => d.pid !== targetId);
  g.players = g.players.filter((p) => p.id !== targetId);
  const oldTurn = g.turn;
  const oldActive = g.turnOrder[oldTurn];
  const targetIdx = g.turnOrder.indexOf(targetId);
  g.turnOrder = g.turnOrder.filter((id) => id !== targetId);

  if (g.phase === 'setup') {
    const oldStep = g.setupStep;
    const oldOrder = g.setupOrder;
    const oldActive = oldOrder[oldStep];
    g.setupOrder = oldOrder.filter((id) => id !== targetId);
    if (oldActive === targetId) {
      const removedUpTo = oldOrder.slice(0, oldStep + 1).filter((id) => id === targetId).length;
      g.setupStep = oldStep + 1 - removedUpTo;
    } else {
      const removedBefore = oldOrder.slice(0, oldStep).filter((id) => id === targetId).length;
      g.setupStep = oldStep - removedBefore;
    }
    g.setupAwaiting = 'settlement';
    g.lastSetupVertex = undefined;
    if (g.setupStep >= g.setupOrder.length) {
      g.phase = 'play';
      g.turn = 0;
      g.dice = null;
    }
  } else {
    if (oldActive === targetId) {
      g.turn = oldTurn % g.turnOrder.length;
      g.dice = null;
      g.freeRoads = 0;
      g.mustMoveRobber = false;
    } else if (targetIdx < oldTurn) {
      g.turn = oldTurn - 1;
    }
  }

  log(g, `${kicker.name} ${target.name} oyuncusunu odadan atti.`);
  if (g.players.length < 2) {
    g.phase = 'over';
    g.dice = null;
    g.winner = undefined;
    g.mustMoveRobber = false;
    log(g, 'Yeterli oyuncu kalmadi, oyun bitti.');
  }
}

export function endGame(g: Game): void {
  if (g.phase === 'lobby' || g.phase === 'over') return;
  g.phase = 'over';
  g.dice = null;
  log(g, 'Oyun sonlandirildi.');
}
