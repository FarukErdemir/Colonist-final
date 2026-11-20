import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import {
  GameError,
  acceptOffer,
  addHex,
  addPlayer,
  addPort,
  build,
  buyDev,
  cancelOffer,
  chat,
  createOffer,
  discard,
  paintHex,
  pickOffer,
  emptyLobby,
  endGame,
  endTurn,
  kick,
  moveRobber,
  placeRoad,
  placeSettlement,
  playDev,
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
} from './game';
import type { DevCard, Game, GameSettings, HexRes, Res } from 'shared';

const DIST = fileURLToPath(new URL('../../client/dist', import.meta.url));
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const http = createServer(async (req, res) => {
  let path: string;
  try {
    path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }
  const file = resolve(DIST, path === '/' ? 'index.html' : path.replace(/^\/+/, ''));
  if (file !== DIST && !file.startsWith(DIST + sep)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
});

const io = new Server(http, { cors: { origin: '*' } });
let game: Game = emptyLobby();

function action(socket: Socket, fn: () => void): void {
  try {
    fn();
    io.emit('state', game);
  } catch (err) {
    if (err instanceof GameError) {
      socket.emit('error', err.message);
    } else {
      console.error(err);
      socket.emit('error', 'Sunucu hatasi');
    }
  }
}

io.on('connection', (socket) => {
  socket.emit('state', game);

  socket.on('join', (name?: unknown) => {
    action(socket, () => {
      addPlayer(game, socket.id, typeof name === 'string' ? name : '');
    });
  });

  socket.on('start', () => {
    action(socket, () => {
      game = startGame(game);
    });
  });

  socket.on('restart', () => {
    action(socket, () => {
      if (game.phase === 'lobby') return;
      game = restart(game);
    });
  });

  socket.on('toLobby', () => {
    action(socket, () => {
      game = toLobby(game);
    });
  });

  socket.on('endGame', () => {
    action(socket, () => {
      endGame(game);
    });
  });

  socket.on('kick', (targetId?: unknown) => {
    action(socket, () => {
      const t = typeof targetId === 'string' ? targetId : '';
      kick(game, socket.id, t);
      io.to(t).emit('kicked');
    });
  });

  socket.on('addHex', (payload?: { q?: number; r?: number; res?: HexRes; num?: number | null }) => {
    action(socket, () => {
      if (typeof payload?.q !== 'number' || typeof payload?.r !== 'number') throw new GameError('Gecersiz kare');
      addHex(game, socket.id, payload.q, payload.r, payload.res as HexRes, payload.num);
    });
  });

  socket.on('paintHex', (payload?: { hexId?: string; res?: HexRes; num?: number }) => {
    action(socket, () => {
      if (!payload?.hexId) throw new GameError('Gecersiz kare');
      if (typeof payload.res === 'string') paintHex(game, socket.id, payload.hexId, { kind: 'res', res: payload.res });
      else if (typeof payload.num === 'number') paintHex(game, socket.id, payload.hexId, { kind: 'num', num: payload.num });
      else throw new GameError('Gecersiz firca');
    });
  });

  socket.on('removeHex', (hexId?: unknown) => {
    action(socket, () => {
      removeHex(game, socket.id, String(hexId ?? ''));
    });
  });

  socket.on('addPort', (payload?: { edgeId?: string; ratio?: number; res?: Res }) => {
    action(socket, () => {
      if (!payload?.edgeId) throw new GameError('Gecersiz kenar');
      if (payload.ratio === 3) addPort(game, socket.id, payload.edgeId, { ratio: 3 });
      else if (payload.ratio === 2) addPort(game, socket.id, payload.edgeId, { ratio: 2, res: payload.res as Res });
      else throw new GameError('Gecersiz liman');
    });
  });

  socket.on('removePort', (edgeId?: unknown) => {
    action(socket, () => {
      removePort(game, socket.id, String(edgeId ?? ''));
    });
  });

  socket.on('randomizeMap', () => {
    action(socket, () => {
      randomizeMap(game, socket.id);
    });
  });

  socket.on('resetMap', () => {
    action(socket, () => {
      resetMap(game, socket.id);
    });
  });

  socket.on('updateSettings', (patch?: Partial<GameSettings>) => {
    action(socket, () => {
      if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
        throw new GameError('Gecersiz ayar');
      }
      updateSettings(game, socket.id, patch);
    });
  });

  socket.on('placeSettlement', (vertexId?: unknown) => {
    action(socket, () => {
      placeSettlement(game, socket.id, String(vertexId ?? ''));
    });
  });

  socket.on('placeRoad', (edgeId?: unknown) => {
    action(socket, () => {
      placeRoad(game, socket.id, String(edgeId ?? ''));
    });
  });

  socket.on('build', (payload?: { kind?: 'road' | 'settlement' | 'city'; id?: string }) => {
    action(socket, () => {
      if (!payload?.kind || !payload.id) throw new GameError('Gecersiz insa');
      build(game, socket.id, payload.kind, payload.id);
    });
  });

  socket.on('buyDev', () => {
    action(socket, () => {
      buyDev(game, socket.id);
    });
  });

  socket.on('playDev', (payload?: { card?: DevCard; res?: Res }) => {
    action(socket, () => {
      if (!payload?.card) throw new GameError('Gecersiz kart');
      playDev(game, socket.id, payload.card, payload.res);
    });
  });

  socket.on('roll', () => {
    action(socket, () => {
      roll(game, socket.id);
    });
  });

  socket.on('resolveRobber', (payload?: { hexId?: string; victimId?: string }) => {
    action(socket, () => {
      if (!payload?.hexId) throw new GameError('Gecersiz kare');
      moveRobber(game, socket.id, payload.hexId, payload.victimId);
    });
  });

  socket.on('discard', (res?: Res) => {
    action(socket, () => {
      discard(game, socket.id, res as Res);
    });
  });

  socket.on('trade', (payload?: { from?: Res; to?: Res }) => {
    action(socket, () => {
      trade(game, socket.id, payload?.from as Res, payload?.to as Res);
    });
  });

  socket.on('createOffer', (payload?: { give?: Res; giveAmt?: number; want?: Res; wantAmt?: number }) => {
    action(socket, () => {
      createOffer(game, socket.id, payload?.give as Res, Number(payload?.giveAmt), payload?.want as Res, Number(payload?.wantAmt));
    });
  });

  socket.on('cancelOffer', () => {
    action(socket, () => {
      cancelOffer(game, socket.id);
    });
  });

  socket.on('acceptOffer', () => {
    action(socket, () => {
      acceptOffer(game, socket.id);
    });
  });

  socket.on('pickOffer', (takerId?: unknown) => {
    action(socket, () => {
      pickOffer(game, socket.id, String(takerId ?? ''));
    });
  });

  socket.on('endTurn', () => {
    action(socket, () => {
      endTurn(game, socket.id);
    });
  });

  socket.on('chat', (text?: unknown) => {
    action(socket, () => {
      chat(game, socket.id, typeof text === 'string' ? text : '');
    });
  });

  socket.on('disconnect', () => {
    if (game.phase !== 'lobby') return;
    game.players = game.players.filter((p) => p.id !== socket.id);
    io.emit('state', game);
  });
});

const PORT = Number(process.env.PORT ?? 3001);
http.listen(PORT, () => console.log('colonist server :' + PORT));
