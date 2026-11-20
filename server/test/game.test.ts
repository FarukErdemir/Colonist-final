import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADJACENT,
  DEFAULT_SETTINGS,
  EDGES,
  EDGE_BY_ID,
  CANDIDATE_CELLS,
  HEXES,
  HEX_BY_ID,
  HEX_VERTICES,
  KNIGHT_BONUS_NEED,
  MAP_RADIUS,
  MAX_HEXES,
  VERTICES,
  VERTEX_BY_ID,
  buildBoard,
  buildingsOf,
  inMap,
  mostBuildingsHolder,
  normalizeSettings,
  placementOptions,
  type Game,
  type Res,
} from 'shared';
import {
  GameError,
  acceptOffer,
  activeId,
  addHex,
  addPlayer,
  addPort,
  emptyLobby,
  cancelOffer,
  createOffer,
  pickOffer,
  buildCity,
  buyDev,
  chat,
  endTurn,
  handSize,
  kick,
  moveRobber,
  newGame,
  placeRoad,
  placeSettlement,
  playDev,
  discard,
  paintHex,
  randomizeMap,
  removeHex,
  removePort,
  resetMap,
  restart,
  roll,
  startGame,
  toLobby,
  trade,
  updateSettings,
  vpOf,
} from '../src/game';

function legalVertices(g: Game): string[] {
  return VERTICES.filter((v) => !g.vertices[v.id] && ADJACENT[v.id].every((n) => !g.vertices[n])).map((v) => v.id);
}

function setupGame(): Game {
  const ids = ['a', 'b'];
  const g = newGame(ids.map((id) => ({ id, name: id.toUpperCase() })));
  for (let i = 0; i < ids.length * 2; i++) {
    const pid = activeId(g)!;
    const vid = legalVertices(g)[0];
    placeSettlement(g, pid, vid);
    const edge = VERTEX_BY_ID[vid].edges.find((eid) => !g.edges[eid])!;
    placeRoad(g, pid, edge);
  }
  return g;
}

test('tahta tutarli: 19 hex, gecerli kose/kenar agi', () => {
  assert.equal(MAP_RADIUS, 7);
  assert.equal(CANDIDATE_CELLS.length, 169);
  assert.equal(MAX_HEXES, CANDIDATE_CELLS.length);
  assert.ok(inMap(6, 0) && !inMap(8, 0));
  assert.equal(HEXES.length, 19);
  assert.equal(VERTICES.length, 54);
  assert.equal(EDGES.length, 72);
  assert.equal(VERTICES.length, Object.keys(VERTEX_BY_ID).length);
  assert.equal(EDGES.length, Object.keys(EDGE_BY_ID).length);
  for (const e of EDGES) {
    assert.ok(VERTEX_BY_ID[e.a]);
    assert.ok(VERTEX_BY_ID[e.b]);
    assert.notEqual(e.a, e.b);
  }
  for (const v of VERTICES) {
    assert.ok(v.hexes.length >= 1 && v.hexes.length <= 3, `kose ${v.id} hex sayisi`);
    assert.ok(v.edges.length >= 2 && v.edges.length <= 3, `kose ${v.id} kenar sayisi`);
  }
});

test('2 oyuncu kurulumu yilan sirasiyla biter, her yerlesim kaynak verir', () => {
  const g = newGame([
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ]);
  assert.deepEqual(g.setupOrder, ['a', 'b', 'b', 'a']);
  for (let i = 0; i < 4; i++) {
    const pid = activeId(g)!;
    const vid = legalVertices(g)[0];
    const p = g.players.find((x) => x.id === pid)!;
    const before = { ...p.res };
    const bankBefore = { ...g.bank };
    placeSettlement(g, pid, vid);
    const expected: Record<Res, number> = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    for (const hid of VERTEX_BY_ID[vid].hexes) {
      const res = HEX_BY_ID[hid].res;
      if (res !== 'desert' && bankBefore[res] > 0) expected[res] += 1;
    }
    for (const res of Object.keys(p.res) as Res[]) {
      assert.equal(p.res[res] - before[res], expected[res], `tur ${i} ${res}`);
      assert.equal(bankBefore[res] - g.bank[res], expected[res], `banka tur ${i} ${res}`);
    }
    const edge = VERTEX_BY_ID[vid].edges.find((eid) => !g.edges[eid])!;
    placeRoad(g, pid, edge);
  }
  assert.equal(g.phase, 'play');
  assert.equal(g.turn, 0);
  assert.equal(g.setupStep, 4);
});

test('insa indikatoru: kurulumda ve oyunda yalniz gecerli yerler', () => {
  const g = newGame([
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ]);
  const first = placementOptions(g, 'a')!;
  assert.deepEqual([...first.vertices].sort(), legalVertices(g).sort());
  assert.deepEqual(first.edges, []);
  assert.equal(placementOptions(g, 'b'), null);

  const vid = first.vertices[0];
  placeSettlement(g, 'a', vid);
  const roads = placementOptions(g, 'a')!;
  assert.deepEqual(
    [...roads.edges].sort(),
    VERTEX_BY_ID[vid].edges.filter((eid) => !g.edges[eid]).sort(),
  );
  assert.deepEqual(roads.vertices, []);
  placeRoad(g, 'a', roads.edges[0]);

  const play = newGame([
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ]);
  play.phase = 'play';
  play.turn = 0;
  const base = legalVertices(play)[0];
  play.vertices[base] = { owner: 'a', city: false };
  const e1 = VERTEX_BY_ID[base].edges[0];
  play.edges[e1] = 'a';
  const e1x = EDGE_BY_ID[e1];
  const far = e1x.a === base ? e1x.b : e1x.a;
  const e2 = VERTEX_BY_ID[far].edges.find((id) => id !== e1)!;
  play.edges[e2] = 'a';

  play.players[0].res = { wood: 1, brick: 1, sheep: 1, wheat: 1, ore: 0 };
  const spots = placementOptions(play, 'a', 'settlement')!;
  assert.ok(spots.vertices.length > 0);
  for (const id of spots.vertices) {
    assert.ok(!play.vertices[id]);
    assert.ok(ADJACENT[id].every((n) => !play.vertices[n]));
    assert.ok(VERTEX_BY_ID[id].edges.some((eid) => play.edges[eid] === 'a'));
  }
  assert.equal(placementOptions(play, 'b', 'settlement'), null);
  play.players[0].res = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  assert.equal(placementOptions(play, 'a', 'settlement'), null);

  play.players[0].res = { wood: 5, brick: 5, sheep: 0, wheat: 2, ore: 3 };
  const cities = placementOptions(play, 'a', 'city')!;
  const own = Object.keys(play.vertices).filter(
    (id) => play.vertices[id].owner === 'a' && !play.vertices[id].city,
  );
  assert.deepEqual([...cities.vertices].sort(), own.sort());

  const roadSpots = placementOptions(play, 'a', 'road')!;
  assert.ok(roadSpots.edges.length > 0);
  for (const eid of roadSpots.edges) {
    const e = EDGE_BY_ID[eid];
    assert.ok(!play.edges[eid]);
    assert.ok(
      [e.a, e.b].every((vid) => {
        const owner = play.vertices[vid]?.owner;
        return owner === undefined || owner === 'a';
      }),
    );
    assert.ok(
      [e.a, e.b].some(
        (vid) =>
          play.vertices[vid]?.owner === 'a' ||
          VERTEX_BY_ID[vid].edges.some((other) => other !== eid && play.edges[other] === 'a'),
      ),
    );
  }
});

test('mesafe kurali: komsu koseye yerlesim atilamaz', () => {
  const g = setupGame();
  const target = Object.entries(g.vertices).find(([, b]) => b.owner === 'b')![0];
  const neighbour = ADJACENT[target].find((vid) => !g.vertices[vid])!;
  assert.throws(() => placeSettlement(g, 'a', neighbour), GameError);
});

test('oyunda yol ucreti wood/brick duser', () => {
  const g = setupGame();
  const p = g.players.find((x) => x.id === 'a')!;
  p.res.wood = 2;
  p.res.brick = 2;
  const aVerts = Object.entries(g.vertices)
    .filter(([, b]) => b.owner === 'a')
    .map(([vid]) => vid);
  const edge = Object.values(EDGE_BY_ID).find(
    (e) =>
      !g.edges[e.id] &&
      (aVerts.includes(e.a) || aVerts.includes(e.b)) &&
      !(g.vertices[e.a] && g.vertices[e.a].owner !== 'a') &&
      !(g.vertices[e.b] && g.vertices[e.b].owner !== 'a'),
  )!;
  placeRoad(g, 'a', edge.id);
  assert.equal(g.edges[edge.id], 'a');
  assert.equal(p.res.wood, 1);
  assert.equal(p.res.brick, 1);
});

test('insa maliyetleri bankaya doner: yol, yerlesim, sehir, guc karti', () => {
  const g = setupGame();
  const a = g.players.find((x) => x.id === 'a')!;
  a.res = { wood: 10, brick: 10, sheep: 10, wheat: 10, ore: 10 };
  g.deck = ['knight'];

  const spend = (cost: Partial<Record<Res, number>>, act: () => void) => {
    const before = { ...g.bank };
    act();
    for (const [r, n] of Object.entries(cost) as [Res, number][]) {
      assert.equal(g.bank[r], before[r] + n, `${r} bankaya donmeli`);
    }
  };

  g.vertices = {};
  g.edges = {};
  const home = VERTICES[0].id;
  g.vertices[home] = { owner: 'a', city: false };
  const roadEdge = EDGE_BY_ID[VERTEX_BY_ID[home].edges[0]];
  spend({ wood: 1, brick: 1 }, () => placeRoad(g, 'a', roadEdge.id));

  const spot = VERTICES.find(
    (v) => !g.vertices[v.id] && !ADJACENT[v.id].includes(home) && ADJACENT[v.id].every((n) => !g.vertices[n]),
  )!;
  g.edges[VERTEX_BY_ID[spot.id].edges[0]] = 'a';
  spend({ wood: 1, brick: 1, sheep: 1, wheat: 1 }, () => placeSettlement(g, 'a', spot.id));

  spend({ wheat: 2, ore: 3 }, () => buildCity(g, 'a', home));

  spend({ sheep: 1, wheat: 1, ore: 1 }, () => buyDev(g, 'a'));
});

test('zar 12: rng 0.999 -> 6+6 ve 12 hex kaynak verir', () => {
  const g = setupGame();
  const hex = HEXES.find((h) => h.num === 12)!;
  if (hex.res === 'desert') throw new Error('12 tasi col olamaz');
  const vid = HEX_VERTICES[hex.id].find((id) => !g.vertices[id])!;
  g.vertices[vid] = { owner: 'a', city: false };
  for (const p of g.players) p.res = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  const expected = HEX_VERTICES[hex.id].filter((id) => g.vertices[id]?.owner === 'a').length;
  roll(g, 'a', () => 0.999);
  assert.deepEqual(g.dice, [6, 6]);
  const a = g.players.find((x) => x.id === 'a')!;
  assert.equal(handSize(a), expected);
  assert.equal(a.res[hex.res], expected);
  if (expected > 0) assert.equal(g.log.at(-1)?.text, `A: +${expected} ${hex.res} aldi.`);
});

test('zar 7: 10 kartli oyuncudan 5 kaynak atilir, endTurn engellenir', () => {
  const g = setupGame();
  const a = g.players.find((x) => x.id === 'a')!;
  a.res = { wood: 10, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  const seq = [0.999, 0];
  roll(g, 'a', () => seq.shift()!);
  assert.deepEqual(g.dice, [6, 1]);
  assert.deepEqual(g.discards, [{ pid: 'a', count: 5 }]);
  assert.equal(g.mustMoveRobber, true);
  assert.throws(() => endTurn(g, 'a'), GameError);
});

test('7: tum atmalar bitmeden haydut tasinmaz, bitince tasinir', () => {
  const g = setupGame();
  const a = g.players.find((x) => x.id === 'a')!;
  const b = g.players.find((x) => x.id === 'b')!;
  a.res = { wood: 10, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  b.res = { wood: 0, brick: 9, sheep: 0, wheat: 0, ore: 0 };
  const seq = [0.999, 0];
  roll(g, 'a', () => seq.shift()!);
  assert.deepEqual(g.discards, [
    { pid: 'a', count: 5 },
    { pid: 'b', count: 4 },
  ]);
  const hex = HEXES.find(
    (h) => h.id !== g.robber && HEX_VERTICES[h.id].some((vid) => g.vertices[vid]?.owner === 'b'),
  )!;
  assert.throws(() => moveRobber(g, 'a', hex.id), GameError);
  for (let i = 0; i < 5; i++) discard(g, 'a', 'wood');
  for (let i = 0; i < 4; i++) discard(g, 'b', 'brick');
  assert.deepEqual(g.discards, []);
  moveRobber(g, 'a', hex.id);
  assert.equal(g.robber, hex.id);
  assert.equal(g.mustMoveRobber, false);
  assert.equal(handSize(b), 4);
});

test('haydut: komsu oyuncudan 1 kart calinir, haydut tasinir', () => {
  const g = setupGame();
  g.mustMoveRobber = true;
  const hex = HEXES.find(
    (h) => h.id !== g.robber && HEX_VERTICES[h.id].some((vid) => g.vertices[vid]?.owner === 'b'),
  )!;
  const b = g.players.find((x) => x.id === 'b')!;
  const a = g.players.find((x) => x.id === 'a')!;
  b.res = { wood: 1, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  a.res = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  moveRobber(g, 'a', hex.id);
  assert.equal(g.robber, hex.id);
  assert.equal(g.mustMoveRobber, false);
  assert.equal(handSize(b), 0);
  assert.equal(handSize(a), 1);
});

test('4:1 banka takasi', () => {
  const g = setupGame();
  g.ports = [];
  const a = g.players.find((x) => x.id === 'a')!;
  a.res = { wood: 4, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  trade(g, 'a', 'wood', 'ore');
  assert.equal(a.res.wood, 0);
  assert.equal(a.res.ore, 1);
});

test('banka biterse uretim vermez', () => {
  const g = setupGame();
  const hex = HEXES.find((h) => h.num === 12)!;
  if (hex.res === 'desert') throw new Error('12 tasi col olamaz');
  const vid = HEX_VERTICES[hex.id].find((id) => !g.vertices[id])!;
  g.vertices[vid] = { owner: 'a', city: false };
  const a = g.players.find((x) => x.id === 'a')!;
  a.res = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  g.bank[hex.res] = 0;
  roll(g, 'a', () => 0.999);
  assert.equal(a.res[hex.res], 0);
  assert.equal(g.bank[hex.res], 0);
});

test('banka takasi stogu korur, bos stok reddedilir', () => {
  const g = setupGame();
  g.ports = [];
  const a = g.players.find((x) => x.id === 'a')!;
  a.res = { wood: 4, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  g.bank.ore = 0;
  assert.throws(() => trade(g, 'a', 'wood', 'ore'), GameError);
  g.bank.ore = 1;
  const woodBefore = g.bank.wood;
  trade(g, 'a', 'wood', 'ore');
  assert.equal(g.bank.ore, 0);
  assert.equal(g.bank.wood, woodBefore + 4);
  assert.equal(a.res.ore, 1);
});

test('7 icin atilan kaynak bankaya doner', () => {
  const g = setupGame();
  const a = g.players.find((x) => x.id === 'a')!;
  a.res = { wood: 10, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  g.bank.wood = 9;
  const seq = [0.999, 0];
  roll(g, 'a', () => seq.shift()!);
  discard(g, 'a', 'wood');
  assert.equal(g.bank.wood, 10);
});

test('en uzun yol 5 kenara ulasinca +2 VP verir', () => {
  const g = setupGame();
  g.vertices = {};
  g.edges = {};
  const chain: string[] = [];
  let v = VERTICES[0].id;
  const seen = new Set([v]);
  while (chain.length < 5) {
    const eid = VERTEX_BY_ID[v].edges.find((id) => {
      const e = EDGE_BY_ID[id];
      return !seen.has(e.a === v ? e.b : e.a);
    })!;
    const e = EDGE_BY_ID[eid];
    v = e.a === v ? e.b : e.a;
    seen.add(v);
    chain.push(eid);
  }
  for (const eid of chain.slice(0, 4)) g.edges[eid] = 'a';
  assert.equal(vpOf(g, 'a'), 0);
  g.edges[chain[4]] = 'a';
  assert.equal(vpOf(g, 'a'), 2);
  assert.equal(vpOf(g, 'b'), 0);
});

test('oyuncular arasi teklif: kur, kabul, sec, tamamla', () => {
  const g = setupGame();
  const a = g.players.find((x) => x.id === 'a')!;
  const b = g.players.find((x) => x.id === 'b')!;
  a.res = { wood: 2, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  b.res = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 1 };
  createOffer(g, 'a', 'wood', 2, 'ore', 1);
  assert.throws(() => acceptOffer(g, 'a'), GameError);
  assert.throws(() => pickOffer(g, 'a', 'b'), GameError);
  acceptOffer(g, 'b');
  assert.throws(() => acceptOffer(g, 'b'), GameError);
  assert.throws(() => pickOffer(g, 'b', 'b'), GameError);
  pickOffer(g, 'a', 'b');
  assert.equal(g.offer, null);
  assert.equal(a.res.ore, 1);
  assert.equal(b.res.wood, 2);
  assert.equal(a.res.wood, 0);
  assert.equal(b.res.ore, 0);
});

test('teklif iptali, ikinci teklif engeli ve kaynak yetmezligi', () => {
  const g = setupGame();
  const a = g.players.find((x) => x.id === 'a')!;
  const b = g.players.find((x) => x.id === 'b')!;
  a.res = { wood: 1, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  createOffer(g, 'a', 'wood', 1, 'ore', 2);
  assert.throws(() => createOffer(g, 'a', 'wood', 1, 'brick', 1), GameError);
  assert.throws(() => cancelOffer(g, 'b'), GameError);
  b.res = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 1 };
  assert.throws(() => acceptOffer(g, 'b'), GameError);
  cancelOffer(g, 'a');
  assert.equal(g.offer, null);
  assert.throws(() => createOffer(g, 'a', 'brick', 1, 'ore', 1), GameError);
});


test('limanlar: 9 liman, 5 ozel + 4 genel, kose paylasmaz', () => {
  const g = newGame([{ id: 'a', name: 'A' }]);
  const board = buildBoard(g.hexes);
  assert.equal(g.ports.length, 9);
  assert.equal(g.ports.filter((p) => p.ratio === 2).length, 5);
  assert.equal(g.ports.filter((p) => p.ratio === 3).length, 4);
  const used = new Set<string>();
  for (const p of g.ports) {
    const e = board.edgeById[p.edgeId];
    assert.ok(e);
    assert.equal(e.hexes.length, 1);
    assert.ok(!used.has(e.a) && !used.has(e.b));
    used.add(e.a);
    used.add(e.b);
  }
});

test('2:1 ozel liman takasi', () => {
  const g = setupGame();
  const board = buildBoard(g.hexes);
  const port = g.ports.find((p) => p.ratio === 2 && p.res === 'wood')!;
  const e = board.edgeById[port.edgeId];
  g.vertices = {};
  g.vertices[e.a] = { owner: 'a', city: false };
  const a = g.players.find((x) => x.id === 'a')!;
  a.res = { wood: 2, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  const bankWood = g.bank.wood;
  trade(g, 'a', 'wood', 'ore');
  assert.equal(a.res.wood, 0);
  assert.equal(a.res.ore, 1);
  assert.equal(g.bank.wood, bankWood + 2);
});

test('3:1 genel liman takasi', () => {
  const g = setupGame();
  const board = buildBoard(g.hexes);
  const port = g.ports.find((p) => p.ratio === 3)!;
  const e = board.edgeById[port.edgeId];
  g.vertices = {};
  g.vertices[e.b] = { owner: 'a', city: false };
  const a = g.players.find((x) => x.id === 'a')!;
  a.res = { wood: 3, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  trade(g, 'a', 'wood', 'ore');
  assert.equal(a.res.wood, 0);
  assert.equal(a.res.ore, 1);
});

test('kucuk haritada 9dan az liman olur', () => {
  const g = newGame([{ id: 'a', name: 'A' }], HEXES.slice(0, 1));
  assert.ok(g.ports.length > 0 && g.ports.length < 9);
  assert.equal(new Set(g.ports.map((p) => p.edgeId)).size, g.ports.length);
});

test('9 VP + sehir -> 10 VP, oyun biter', () => {
  const g = setupGame();
  for (const [vid, b] of Object.entries(g.vertices)) if (b.owner === 'a') delete g.vertices[vid];
  const free = VERTICES.filter((v) => !g.vertices[v.id]).map((v) => v.id);
  for (let i = 0; i < 3; i++) g.vertices[free[i]] = { owner: 'a', city: true };
  for (let i = 3; i < 6; i++) g.vertices[free[i]] = { owner: 'a', city: false };
  assert.equal(vpOf(g, 'a'), 9);
  g.players.find((x) => x.id === 'a')!.res = { wood: 0, brick: 0, sheep: 0, wheat: 2, ore: 3 };
  buildCity(g, 'a', free[3]);
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, 'a');
});

test('sohbet mesaji loga yazilir, 200 karakterle sinirlanir', () => {
  const g = setupGame();
  chat(g, 'a', '  merhaba  ');
  assert.equal(g.log.at(-1)?.text, 'A: merhaba');
  assert.equal(g.log.at(-1)?.pid, 'a');
  assert.equal(g.log.at(-1)?.chat, true);
  chat(g, 'a', 'x'.repeat(500));
  assert.equal(g.log.at(-1)?.text, 'A: ' + 'x'.repeat(200));
  const count = g.log.length;
  chat(g, 'a', '   ');
  assert.equal(g.log.length, count);
});
test('harita yapici: hex ekle, boya, sil', () => {
  const g = emptyLobby();
  addPlayer(g, 'a', 'A');
  assert.equal(g.hexes.length, 19);

  removeHex(g, 'a', g.hexes[0].id);
  assert.equal(g.hexes.length, 18);

  addHex(g, 'a', 3, 0, 'ore', 12);
  const added = g.hexes.find((h) => h.q === 3 && h.r === 0)!;
  assert.equal(added.res, 'ore');
  assert.equal(added.num, 12);
  assert.throws(() => addHex(g, 'a', 3, 0, 'wood', 8), GameError);
  assert.throws(() => addHex(g, 'a', 8, 0, 'wood', 8), GameError);

  paintHex(g, 'a', added.id, { kind: 'res', res: 'desert' });
  assert.equal(added.num, null);
  assert.equal(g.hexes.find((h) => h.id === g.robber)!.res, 'desert');
  assert.throws(() => paintHex(g, 'a', added.id, { kind: 'num', num: 5 }), GameError);

  paintHex(g, 'a', added.id, { kind: 'res', res: 'wood' });
  assert.equal(added.num, 8);
  paintHex(g, 'a', added.id, { kind: 'num', num: 5 });
  assert.equal(added.num, 5);

  resetMap(g, 'a');
  assert.equal(g.hexes.length, 19);
  assert.equal(g.hexes.find((h) => h.res === 'desert')!.num, null);
});

test('harita: rastgele dagitim ve ozel harita oyuna tasinir', () => {
  const g = emptyLobby();
  addPlayer(g, 'a', 'A');
  addPlayer(g, 'b', 'B');
  randomizeMap(g, 'a', () => 0.42);
  const resCount = (res: string) => g.hexes.filter((h) => h.res === res).length;
  assert.equal(resCount('wood'), 4);
  assert.equal(resCount('sheep'), 4);
  assert.equal(resCount('wheat'), 4);
  assert.equal(resCount('brick'), 3);
  assert.equal(resCount('ore'), 3);
  assert.equal(resCount('desert'), 1);
  assert.deepEqual(
    g.hexes.filter((h) => h.res !== 'desert').map((h) => h.num!).sort((x, y) => x - y),
    [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12],
  );
  assert.equal(g.ports.length, 9);
  assert.equal(g.ports.filter((p) => p.ratio === 2).length, 5);
  assert.equal(g.ports.filter((p) => p.ratio === 3).length, 4);
  const custom = g.hexes.find((h) => h.num === 12)!;
  paintHex(g, 'a', custom.id, { kind: 'res', res: 'ore' });

  const started = startGame(g);
  assert.equal(started.phase, 'setup');
  assert.equal(started.hexes.length, 19);
  assert.equal(started.hexes.find((h) => h.id === custom.id)!.res, 'ore');
  assert.notEqual(started.hexes, g.hexes);
});

test('harita yapici: rastgele tek renkli haritaya yeni renkler uretir', () => {
  const g = emptyLobby();
  addPlayer(g, 'a', 'A');
  addPlayer(g, 'b', 'B');
  addHex(g, 'a', 3, 3, 'desert', null);
  for (const h of g.hexes) {
    h.res = 'wood';
    h.num = 8;
  }
  randomizeMap(g, 'a', () => 0.42);
  assert.equal(g.hexes.length, 20);
  assert.ok(new Set(g.hexes.map((h) => h.res)).size > 1);
});

test('harita tek parca olmak zorunda degil', () => {
  const g = emptyLobby();
  addPlayer(g, 'a', 'A');
  addPlayer(g, 'b', 'B');
  addHex(g, 'a', 3, 3, 'wood', 8);
  const started = startGame(g);
  assert.equal(started.phase, 'setup');
  assert.equal(started.hexes.length, 20);
  assert.equal(started.hexes.find((h) => h.q === 3 && h.r === 3)!.res, 'wood');
});

test('ozel harita uretimde kullanilir: 12 atilinca ore gelir', () => {
  const g = emptyLobby();
  addPlayer(g, 'a', 'A');
  addPlayer(g, 'b', 'B');
  const hex12 = g.hexes.find((h) => h.num === 12)!;
  paintHex(g, 'a', hex12.id, { kind: 'res', res: 'ore' });

  const started = startGame(g);
  const custom = started.hexes.find((h) => h.id === hex12.id)!;
  const board = buildBoard(started.hexes);
  const vid = board.hexVertices[custom.id].find((id) => !started.vertices[id])!;
  started.vertices[vid] = { owner: 'a', city: false };
  const a = started.players.find((p) => p.id === 'a')!;
  a.res = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  started.phase = 'play';
  started.turn = 0;

  roll(started, 'a', () => 0.999);
  assert.equal(a.res.ore, 1);
});

test('gecersiz harita baslatilamaz', () => {
  const g = emptyLobby();
  addPlayer(g, 'a', 'A');
  addPlayer(g, 'b', 'B');
  const h = g.hexes.find((x) => x.res !== 'desert')!;
  h.num = 7;
  assert.throws(() => startGame(g), GameError);
});

test('harita yapici: liman ekle/kaldir ve oyuna tasinir', () => {
  const g = emptyLobby();
  addPlayer(g, 'a', 'A');
  addPlayer(g, 'b', 'B');
  g.ports = [];
  const board = buildBoard(g.hexes);
  const coast = board.edges.find((e) => e.hexes.length === 1);
  assert.ok(coast);
  addPort(g, 'a', coast.id, { ratio: 2, res: 'wood' });
  assert.deepEqual(g.ports, [{ edgeId: coast.id, ratio: 2, res: 'wood' }]);

  assert.throws(() => addPort(g, 'a', coast.id, { ratio: 3 }), GameError);
  const inland = board.edges.find((e) => e.hexes.length === 2);
  assert.ok(inland);
  assert.throws(() => addPort(g, 'a', inland.id, { ratio: 3 }), GameError);
  const shared = board.edges.find(
    (e) =>
      e.id !== coast.id &&
      e.hexes.length === 1 &&
      (e.a === coast.a || e.a === coast.b || e.b === coast.a || e.b === coast.b),
  );
  assert.ok(shared);
  addPort(g, 'a', shared.id, { ratio: 3 });
  assert.equal(g.ports.length, 2);

  for (const e of board.edges.filter((x) => x.hexes.length === 1)) {
    if (!g.ports.some((p) => p.edgeId === e.id)) addPort(g, 'a', e.id, { ratio: 3 });
  }
  assert.ok(g.ports.length > 9);
  const portsBefore = g.ports.map((p) => ({ ...p }));
  const started = startGame(g);
  assert.deepEqual(started.ports, portsBefore);

  const lobby = toLobby(started);
  assert.deepEqual(lobby.ports, portsBefore);
  addPlayer(lobby, 'a', 'A');
  removePort(lobby, 'a', coast.id);
  assert.equal(lobby.ports.length, portsBefore.length - 1);
});

test('menuye alinca oyuncular odadan cikar, harita ve limanlar kalir', () => {
  const g = emptyLobby();
  addPlayer(g, 'a', 'A');
  addPlayer(g, 'b', 'B');
  const coast = buildBoard(g.hexes).edges.find((e) => e.hexes.length === 1)!;
  g.ports = [{ edgeId: coast.id, ratio: 2, res: 'wood' }];

  const started = startGame(g);
  const lobby = toLobby(started);
  assert.equal(lobby.phase, 'lobby');
  assert.equal(lobby.players.length, 0);
  assert.equal(lobby.turnOrder.length, 0);
  assert.equal(lobby.setupOrder.length, 0);
  assert.equal(lobby.setupStep, 0);
  assert.equal(lobby.discards.length, 0);
  assert.equal(lobby.offer, null);
  assert.deepEqual(lobby.hexes, started.hexes);
  assert.deepEqual(lobby.ports, started.ports);
  assert.ok(lobby.log.some((l) => l.text.includes('yeniden katilmali')));

  addPlayer(lobby, 'a', 'A');
  assert.equal(lobby.players[0].id, 'a');
  addPlayer(lobby, 'b', 'B');
  addPlayer(lobby, 'c', 'C');
  addPlayer(lobby, 'd', 'D');
  assert.equal(lobby.players.length, 4);
  assert.throws(() => addPlayer(lobby, 'e', 'E'), GameError);
  assert.equal(lobby.players.length, 4);

  const again = startGame(lobby);
  assert.equal(again.players.length, 4);
  assert.deepEqual(again.hexes, started.hexes);
  assert.deepEqual(again.ports, started.ports);
});

test('guc kartlari: 25 kartlik deste, satin alma ve zafer puani', () => {
  const g = newGame([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
  const count = (card: string) => g.deck.filter((c) => c === card).length;
  assert.equal(g.deck.length, 25);
  assert.equal(count('knight'), 14);
  assert.equal(count('road'), 2);
  assert.equal(count('plenty'), 2);
  assert.equal(count('monopoly'), 2);
  assert.equal(count('vp'), 5);

  g.phase = 'play';
  g.turn = 0;
  const a = g.players.find((p) => p.id === 'a')!;
  a.res = { wood: 0, brick: 0, sheep: 1, wheat: 1, ore: 1 };
  g.deck = ['vp'];
  buyDev(g, 'a');
  assert.deepEqual(a.dev, ['vp']);
  assert.equal(vpOf(g, 'a'), 1);
  assert.equal(a.res.sheep, 0);
  assert.throws(() => buyDev(g, 'a'), GameError);
});

test('guc karti: tekel, bol kazanc ve yol insasi', () => {
  const g = setupGame();
  const a = g.players.find((p) => p.id === 'a')!;
  const b = g.players.find((p) => p.id === 'b')!;
  a.res = { wood: 0, brick: 0, sheep: 3, wheat: 3, ore: 3 };
  b.res = { wood: 0, brick: 0, sheep: 2, wheat: 0, ore: 0 };

  g.deck = ['monopoly'];
  buyDev(g, 'a');
  playDev(g, 'a', 'monopoly', 'sheep');
  assert.equal(b.res.sheep, 0);
  assert.equal(a.res.sheep, 4);

  g.deck = ['plenty'];
  buyDev(g, 'a');
  const oreBefore = g.bank.ore;
  playDev(g, 'a', 'plenty', 'ore');
  assert.equal(a.res.ore, 3);
  assert.equal(g.bank.ore, oreBefore - 2);

  a.res = { wood: 0, brick: 0, sheep: 1, wheat: 1, ore: 1 };
  g.deck = ['road'];
  buyDev(g, 'a');
  playDev(g, 'a', 'road');
  assert.equal(g.freeRoads, 2);
  const options = placementOptions(g, 'a', 'road');
  assert.ok(options && options.edges.length > 0);
  placeRoad(g, 'a', options!.edges[0]);
  assert.equal(g.freeRoads, 1);
  assert.equal(a.res.wood, 0);
});

test('guc karti: sovalye haydudu oynatir', () => {
  const g = setupGame();
  const a = g.players.find((p) => p.id === 'a')!;
  a.res = { wood: 0, brick: 0, sheep: 1, wheat: 1, ore: 1 };
  g.deck = ['knight'];
  buyDev(g, 'a');
  playDev(g, 'a', 'knight');
  assert.equal(g.mustMoveRobber, true);
  assert.deepEqual(a.dev, []);
});

test('lobide kick: oyuncu odadan atilir, yeniden katilan benzersiz renk alir', () => {
  const g = emptyLobby();
  addPlayer(g, 'a', 'A');
  addPlayer(g, 'b', 'B');
  addPlayer(g, 'c', 'C');
  assert.throws(() => kick(g, 'b', 'b'), GameError);
  assert.throws(() => kick(g, 'b', 'yok'), GameError);
  kick(g, 'a', 'b');
  assert.deepEqual(
    g.players.map((p) => p.id),
    ['a', 'c'],
  );
  assert.ok(g.log.at(-1)!.text.includes('odadan atti'));
  addPlayer(g, 'd', 'D');
  const colors = g.players.map((p) => p.color);
  assert.equal(new Set(colors).size, colors.length);
});

test('oyunda kick: atilanin taslari ve teklifi silinir, sira dogru kalir', () => {
  const g = newGame([
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
    { id: 'c', name: 'C' },
  ]);
  g.phase = 'play';
  g.turn = 0;
  const v1 = VERTICES[0].id;
  const v2 = VERTICES[1].id;
  g.vertices[v1] = { owner: 'a', city: false };
  g.vertices[v2] = { owner: 'b', city: false };
  const e1 = EDGES[0].id;
  const e2 = EDGES[1].id;
  g.edges[e1] = 'a';
  g.edges[e2] = 'b';
  g.players.find((p) => p.id === 'a')!.res.wood = 1;
  createOffer(g, 'a', 'wood', 1, 'ore', 1);
  g.dice = [3, 4];
  g.freeRoads = 2;
  g.mustMoveRobber = true;

  kick(g, 'b', 'a');
  assert.deepEqual(
    g.players.map((p) => p.id),
    ['b', 'c'],
  );
  assert.deepEqual(g.turnOrder, ['b', 'c']);
  assert.equal(activeId(g), 'b');
  assert.equal(g.turn, 0);
  assert.equal(g.dice, null);
  assert.equal(g.freeRoads, 0);
  assert.equal(g.mustMoveRobber, false);
  assert.ok(!g.vertices[v1]);
  assert.ok(!g.edges[e1]);
  assert.equal(g.vertices[v2].owner, 'b');
  assert.equal(g.edges[e2], 'b');
  assert.equal(g.offer, null);
});

test('oyunda kick: aktif olmayan oyuncu silinince turn indexi kayar', () => {
  const g = newGame([
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
    { id: 'c', name: 'C' },
  ]);
  g.phase = 'play';
  g.turn = 1;
  g.offer = { from: 'b', give: 'wood', giveAmt: 1, want: 'ore', wantAmt: 1, accepts: ['a'] };
  kick(g, 'c', 'a');
  assert.deepEqual(g.turnOrder, ['b', 'c']);
  assert.equal(g.turn, 0);
  assert.equal(activeId(g), 'b');
  assert.ok(g.offer);
  assert.deepEqual(g.offer!.accepts, []);
});

test('2 oyuncudan biri atilinca oyun biter', () => {
  const g = setupGame();
  kick(g, 'a', 'b');
  assert.equal(g.players.length, 1);
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, undefined);
  assert.equal(g.dice, null);
  assert.equal(g.mustMoveRobber, false);
  assert.ok(g.log.some((l) => l.text.includes('oyun bitti')));

  const finished = setupGame();
  finished.phase = 'over';
  assert.throws(() => kick(finished, 'a', 'b'), GameError);
});

test('kurulumda kick: atilan aktif oyuncunun sirasi devralinir', () => {
  const g = newGame([
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
    { id: 'c', name: 'C' },
  ]);
  assert.equal(activeId(g), 'a');
  kick(g, 'b', 'a');
  assert.deepEqual(
    g.players.map((p) => p.id),
    ['b', 'c'],
  );
  assert.deepEqual(g.setupOrder, ['b', 'c', 'c', 'b']);
  assert.equal(g.setupStep, 0);
  assert.equal(activeId(g), 'b');
  assert.equal(g.setupAwaiting, 'settlement');
  assert.equal(g.lastSetupVertex, undefined);
  assert.equal(g.phase, 'setup');
});

test('kurulumda son aktif oyuncu atilinca oyun baslar', () => {
  const g = newGame([
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
    { id: 'c', name: 'C' },
  ]);
  g.setupStep = 5;
  kick(g, 'b', 'a');
  assert.deepEqual(g.setupOrder, ['b', 'c', 'c', 'b']);
  assert.equal(g.setupStep, 4);
  assert.equal(g.phase, 'play');
  assert.equal(g.turn, 0);
  assert.equal(g.dice, null);
  assert.equal(activeId(g), 'b');
});

test('ayarlar: varsayilanlar ve sovalye sayaci', () => {
  const lobby = emptyLobby();
  assert.deepEqual(lobby.settings, DEFAULT_SETTINGS);
  assert.deepEqual(lobby.settings, normalizeSettings({}));
  addPlayer(lobby, 'a', 'A');
  assert.equal(lobby.players[0].knights, 0);

  const g = newGame([
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ]);
  assert.deepEqual(g.settings, DEFAULT_SETTINGS);
  for (const p of g.players) assert.equal(p.knights, 0);
});

test('ayarlar: lobide guncellenir, sinirlanir; uye olmayan ve baslamis oyun reddedilir', () => {
  const g = emptyLobby();
  addPlayer(g, 'a', 'A');
  updateSettings(g, 'a', { winVp: 15, discardThreshold: 8 });
  assert.equal(g.settings.winVp, 15);
  assert.equal(g.settings.discardThreshold, 8);
  assert.equal(g.settings.longestRoadVp, 2);

  updateSettings(g, 'a', { winVp: 0, discardThreshold: 500, longestRoadVp: -1, mostBuildingsVp: 0 });
  assert.deepEqual(g.settings, {
    winVp: 1,
    discardThreshold: 99,
    longestRoadVp: 0,
    mostBuildings: false,
    mostBuildingsVp: 1,
    knightBonus: false,
  });

  updateSettings(g, 'a', { mostBuildings: true, knightBonus: true });
  assert.equal(g.settings.mostBuildings, true);
  assert.equal(g.settings.knightBonus, true);
  updateSettings(g, 'a', {
    mostBuildings: 0 as unknown as boolean,
    knightBonus: '' as unknown as boolean,
  });
  assert.equal(g.settings.mostBuildings, false);
  assert.equal(g.settings.knightBonus, false);

  assert.throws(() => updateSettings(g, 'yok', { winVp: 5 }), GameError);

  addPlayer(g, 'b', 'B');
  const started = startGame(g);
  assert.throws(() => updateSettings(started, 'a', { winVp: 5 }), GameError);
});

test('ayarlar: startGame, toLobby ve restart ayarlari korur', () => {
  const g = emptyLobby();
  addPlayer(g, 'a', 'A');
  addPlayer(g, 'b', 'B');
  updateSettings(g, 'a', {
    winVp: 12,
    discardThreshold: 6,
    longestRoadVp: 3,
    mostBuildings: true,
    mostBuildingsVp: 4,
    knightBonus: true,
  });
  const saved = { ...g.settings };
  const started = startGame(g);
  assert.deepEqual(started.settings, saved);
  const lobby = toLobby(started);
  assert.deepEqual(lobby.settings, saved);
  const restarted = restart(started);
  assert.deepEqual(restarted.settings, saved);
});

test('winVp ayari kazanmayi belirler', () => {
  const eleven = (winVp: number) => {
    const g = setupGame();
    g.settings.winVp = winVp;
    for (const [vid, b] of Object.entries(g.vertices)) if (b.owner === 'a') delete g.vertices[vid];
    const free = VERTICES.filter((v) => !g.vertices[v.id]).map((v) => v.id);
    for (let i = 0; i < 3; i++) g.vertices[free[i]] = { owner: 'a', city: true };
    for (let i = 3; i < 7; i++) g.vertices[free[i]] = { owner: 'a', city: false };
    g.players.find((x) => x.id === 'a')!.res = { wood: 0, brick: 0, sheep: 0, wheat: 2, ore: 3 };
    return { g, spot: free[3] };
  };

  const high = eleven(12);
  assert.equal(vpOf(high.g, 'a'), 10);
  buildCity(high.g, 'a', high.spot);
  assert.equal(vpOf(high.g, 'a'), 11);
  assert.equal(high.g.phase, 'play');
  assert.equal(high.g.winner, undefined);

  const low = eleven(11);
  assert.equal(vpOf(low.g, 'a'), 10);
  buildCity(low.g, 'a', low.spot);
  assert.equal(low.g.phase, 'over');
  assert.equal(low.g.winner, 'a');
});

test('discardThreshold ayari 7 cezasini belirler (kesin buyuk olmali)', () => {
  const empty = (g: Game) => {
    for (const p of g.players) p.res = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  };

  const over = setupGame();
  over.settings.discardThreshold = 3;
  empty(over);
  over.players.find((x) => x.id === 'a')!.res.wood = 4;
  const overSeq = [0.999, 0];
  roll(over, 'a', () => overSeq.shift()!);
  assert.deepEqual(over.discards, [{ pid: 'a', count: 2 }]);

  const exact = setupGame();
  exact.settings.discardThreshold = 3;
  empty(exact);
  exact.players.find((x) => x.id === 'a')!.res.wood = 3;
  const exactSeq = [0.999, 0];
  roll(exact, 'a', () => exactSeq.shift()!);
  assert.deepEqual(exact.discards, []);
  assert.equal(exact.mustMoveRobber, true);
});

test('longestRoadVp ayari en uzun yol puanini belirler', () => {
  const g = setupGame();
  g.vertices = {};
  g.edges = {};
  const chain: string[] = [];
  let v = VERTICES[0].id;
  const seen = new Set([v]);
  while (chain.length < 5) {
    const eid = VERTEX_BY_ID[v].edges.find((id) => {
      const e = EDGE_BY_ID[id];
      return !seen.has(e.a === v ? e.b : e.a);
    })!;
    const e = EDGE_BY_ID[eid];
    v = e.a === v ? e.b : e.a;
    seen.add(v);
    chain.push(eid);
  }
  for (const eid of chain) g.edges[eid] = 'a';
  assert.equal(vpOf(g, 'a'), 2);
  g.settings.longestRoadVp = 3;
  assert.equal(vpOf(g, 'a'), 3);
  g.settings.longestRoadVp = 0;
  assert.equal(vpOf(g, 'a'), 0);
});

test('en fazla bina: sehir 1 sayilir, bonus ayara bagli, esitlikte kimse almaz', () => {
  const g = setupGame();
  g.vertices = {};
  const free = VERTICES.map((v) => v.id);
  g.vertices[free[0]] = { owner: 'a', city: true };
  g.vertices[free[1]] = { owner: 'a', city: true };
  for (let i = 2; i < 5; i++) g.vertices[free[i]] = { owner: 'b', city: false };

  assert.equal(buildingsOf(g, 'a'), 2);
  assert.equal(buildingsOf(g, 'b'), 3);
  assert.equal(mostBuildingsHolder(g), 'b');
  assert.equal(vpOf(g, 'a'), 4);
  assert.equal(vpOf(g, 'b'), 3);

  g.settings.mostBuildings = true;
  assert.equal(vpOf(g, 'a'), 4);
  assert.equal(vpOf(g, 'b'), 3 + g.settings.mostBuildingsVp);

  g.vertices[free[5]] = { owner: 'a', city: false };
  assert.equal(mostBuildingsHolder(g), undefined);
  assert.equal(vpOf(g, 'a'), 5);
  assert.equal(vpOf(g, 'b'), 3);
});

test('bonuslar kurulumda sayilmaz, oyun baslayinca sayilir', () => {
  const g = newGame([
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ]);
  g.settings.mostBuildings = true;
  g.vertices[VERTICES[0].id] = { owner: 'a', city: false };
  g.vertices[VERTICES[1].id] = { owner: 'b', city: true };
  g.vertices[VERTICES[2].id] = { owner: 'b', city: false };
  assert.equal(g.phase, 'setup');
  assert.equal(vpOf(g, 'b'), 3);
  g.phase = 'play';
  assert.equal(vpOf(g, 'b'), 3 + g.settings.mostBuildingsVp);
});

test('sovalye bonusu: sayac her zaman artar, +2 VP yalniz ayar acik ve 2 karta', () => {
  assert.equal(KNIGHT_BONUS_NEED, 2);

  const bonus = setupGame();
  bonus.settings.knightBonus = true;
  const a = bonus.players.find((x) => x.id === 'a')!;
  a.res = { wood: 0, brick: 0, sheep: 5, wheat: 5, ore: 5 };
  const base = vpOf(bonus, 'a');
  bonus.deck = ['knight'];
  buyDev(bonus, 'a');
  playDev(bonus, 'a', 'knight');
  assert.equal(a.knights, 1);
  assert.equal(vpOf(bonus, 'a'), base);
  bonus.mustMoveRobber = false;
  bonus.deck = ['knight'];
  buyDev(bonus, 'a');
  playDev(bonus, 'a', 'knight');
  assert.equal(a.knights, 2);
  assert.equal(vpOf(bonus, 'a'), base + 2);

  const plain = setupGame();
  const plainA = plain.players.find((x) => x.id === 'a')!;
  plainA.res = { wood: 0, brick: 0, sheep: 5, wheat: 5, ore: 5 };
  const plainBase = vpOf(plain, 'a');
  for (let i = 0; i < 2; i++) {
    plain.deck = ['knight'];
    buyDev(plain, 'a');
    playDev(plain, 'a', 'knight');
    plain.mustMoveRobber = false;
  }
  assert.equal(plainA.knights, 2);
  assert.equal(vpOf(plain, 'a'), plainBase);
});

