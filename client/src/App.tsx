import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { RES_LIST, buildBoard, placementOptions } from 'shared';
import type { Game, Player } from 'shared';
import Board from './components/Board';
import Chat from './components/Chat';
import Lobby from './components/Lobby';
import MapBuilder from './components/MapBuilder';
import OfferPanel from './components/OfferPanel';
import Sidebar, { RES_EMOJI, RES_NAME, type BuildMode } from './components/Sidebar';
import { initAudio, sfx, soundOn, toggleSound } from './sound';

const URL =
  import.meta.env.VITE_SERVER_URL ??
  (import.meta.env.DEV ? 'http://' + location.hostname + ':3001' : location.origin);

export default function App() {
  const [socket] = useState(() => io(URL));
  const [me, setMe] = useState('');
  const [game, setGame] = useState<Game | null>(null);
  const [toast, setToast] = useState<{ msg: string } | null>(null);
  const [mode, setMode] = useState<BuildMode | null>(null);
  const [robberHex, setRobberHex] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [sound, setSound] = useState(soundOn);

  useEffect(() => {
    const onConnect = () => setMe(socket.id ?? '');
    const onState = (state: Game) => setGame(state);
    const onError = (msg: string) => {
      setToast({ msg });
      sfx('error');
    };

    socket.on('connect', onConnect);
    socket.on('state', onState);
    socket.on('error', onError);
    if (socket.connected) setMe(socket.id ?? '');

    return () => {
      socket.off('connect', onConnect);
      socket.off('state', onState);
      socket.off('error', onError);
    };
  }, [socket]);

  // Ses, tarayicinin kilitledigi AudioContext'i ilk tiklama/hareketle acar.
  useEffect(() => {
    const unlock = () => initAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  const prevGame = useRef<Game | null>(null);
  useEffect(() => {
    const prev = prevGame.current;
    prevGame.current = game;
    if (!game || !prev) return;
    const pid = game.phase === 'setup' ? game.setupOrder[game.setupStep] : game.turnOrder[game.turn];
    const prevPid = prev.phase === 'setup' ? prev.setupOrder[prev.setupStep] : prev.turnOrder[prev.turn];
    if (game.phase === 'over' && prev.phase !== 'over') {
      sfx('win');
      return;
    }
    if (game.dice && JSON.stringify(game.dice) !== JSON.stringify(prev.dice)) sfx('dice');
    if (pid !== prevPid && pid === me) sfx('turn');
    const built = (s: Game) =>
      Object.values(s.edges).filter((o) => o === me).length +
      Object.values(s.vertices).filter((b) => b.owner === me).length;
    if (built(game) > built(prev)) sfx('build');
    const cards = (s: Game) => {
      const p = s.players.find((x) => x.id === me);
      return p ? RES_LIST.reduce((n, r) => n + p.res[r], 0) : 0;
    };
    if (cards(game) > cards(prev)) sfx('gain');
  }, [game, me]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const currentId = game ? (game.phase === 'setup' ? game.setupOrder[game.setupStep] : game.turnOrder[game.turn]) : '';
  const myTurn = !!game && me !== '' && currentId === me;
  const blocked = !!game && (game.mustMoveRobber || game.discards.length > 0);

  const menuAction = (event: string, question: string) => {
    if (!window.confirm(question)) return;
    socket.emit(event);
    setMenuOpen(false);
  };

  useEffect(() => {
    if (!myTurn) setMode(null);
  }, [myTurn]);

  useEffect(() => {
    if (!game?.mustMoveRobber) setRobberHex(null);
  }, [game]);

  useEffect(() => {
    if (game?.phase !== 'lobby') setBuilderOpen(false);
  }, [game?.phase]);

  const turnKey = game ? game.phase + ':' + (game.phase === 'setup' ? game.setupStep : game.turn) : '';
  const [turnStartedAt, setTurnStartedAt] = useState(() => Date.now());
  useEffect(() => {
    setTurnStartedAt(Date.now());
  }, [turnKey]);

  if (!game) return <div className="loading">Sunucuya bağlanılıyor...</div>;

  const myPlayer = game.players.find((p) => p.id === me);
  const myDiscard = game.discards.find((d) => d.pid === me);
  const robberCandidatesFor = (hexId: string): Player[] => {
    const owners = new Set<string>();
    for (const vid of buildBoard(game.hexes).hexVertices[hexId] ?? []) {
      const owner = game.vertices[vid]?.owner;
      if (owner && owner !== me) owners.add(owner);
    }
    return game.players.filter((p) => owners.has(p.id) && RES_LIST.some((r) => p.res[r] > 0));
  };

  const placement = placementOptions(game, me, mode);

  const onVertex = (vertexId: string) => {
    if (!myTurn) return;
    if (game.phase === 'setup') {
      if (game.setupAwaiting === 'settlement') socket.emit('placeSettlement', vertexId);
      return;
    }
    if (game.phase !== 'play' || blocked) return;
    if (mode === 'settlement' || mode === 'city') {
      socket.emit('build', { kind: mode, id: vertexId });
      setMode(null);
    }
  };

  const onEdge = (edgeId: string) => {
    if (!myTurn) return;
    if (game.phase === 'setup') {
      if (game.setupAwaiting === 'road') socket.emit('placeRoad', edgeId);
      return;
    }
    if (game.phase !== 'play' || blocked || mode !== 'road') return;
    socket.emit('build', { kind: 'road', id: edgeId });
    setMode(null);
  };

  const onHex = (hexId: string) => {
    if (!myTurn || !game.mustMoveRobber) return;
    if (game.discards.length > 0) {
      const pending = game.discards
        .map((d) => `${game.players.find((p) => p.id === d.pid)?.name ?? '?'} (${d.count})`)
        .join(', ');
      setToast({ msg: `Haydut için önce kaynak atılmalı: ${pending}` });
      return;
    }
    const candidates = robberCandidatesFor(hexId);
    if (candidates.length === 1) socket.emit('resolveRobber', { hexId, victimId: candidates[0].id });
    else if (candidates.length === 0) socket.emit('resolveRobber', { hexId });
    else setRobberHex(hexId);
  };

  const onResolveRobber = (victimId: string) => {
    if (!robberHex) return;
    socket.emit('resolveRobber', { hexId: robberHex, victimId });
    setRobberHex(null);
  };

  if (game.phase === 'lobby') {
    return (
      <>
        <Lobby
          players={game.players}
          me={me}
          onJoin={(name) => socket.emit('join', name)}
          onStart={() => socket.emit('start')}
          onEditMap={() => setBuilderOpen(true)}
        />
        {builderOpen && (
          <MapBuilder
            game={game}
            onClose={() => setBuilderOpen(false)}
            onAdd={(q, r, res, num) => socket.emit('addHex', { q, r, res, num })}
            onPaint={(hid, brush) => socket.emit('paintHex', { hexId: hid, ...brush })}
            onRemove={(hid) => socket.emit('removeHex', hid)}
            onAddPort={(edgeId, port) => socket.emit('addPort', { edgeId, ...port })}
            onRemovePort={(edgeId) => socket.emit('removePort', edgeId)}
            onRandom={() => socket.emit('randomizeMap')}
            onReset={() => socket.emit('resetMap')}
          />
        )}
        {toast && <div className="toast">{toast.msg}</div>}
      </>
    );
  }

  return (
    <div className="app">
      <button
        type="button"
        className="menu-btn"
        aria-label="Menü"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        ☰
      </button>
      {menuOpen && (
        <div className="menu glass" role="menu" aria-label="Oyun menüsü">
          <button className="btn" role="menuitem" onClick={() => menuAction('restart', 'Oyun yeniden kurulsun mu?')}>
            Yeniden kur
          </button>
          <button className="btn" role="menuitem" onClick={() => menuAction('toLobby', 'Menüye dönülsün mü?')}>
            Menüye çık
          </button>
          <button className="btn" role="menuitem" onClick={() => menuAction('endGame', 'Oyun sonlandırılsın mı?')}>
            Oyunu sonlandır
          </button>
          <button className="btn" role="menuitem" onClick={() => setSound(toggleSound())}>
            {sound ? '🔊 Sesi kapat' : '🔇 Sesi aç'}
          </button>
        </div>
      )}
      <main className="board-area">
        <Board game={game} onVertex={onVertex} onEdge={onEdge} onHex={onHex} placement={placement} />
      </main>
      <OfferPanel
        game={game}
        me={me}
        onCancel={() => socket.emit('cancelOffer')}
        onAccept={() => socket.emit('acceptOffer')}
        onPick={(pid) => socket.emit('pickOffer', pid)}
      />
      <Sidebar
        game={game}
        me={me}
        myTurn={myTurn}
        mode={mode}
        onMode={setMode}
        robberHex={robberHex}
        victims={robberHex ? robberCandidatesFor(robberHex) : []}
        onRoll={() => socket.emit('roll')}
        onEndTurn={() => socket.emit('endTurn')}
        onTrade={(from, to) => socket.emit('trade', { from, to })}
        onOffer={(give, giveAmt, want, wantAmt) => socket.emit('createOffer', { give, giveAmt, want, wantAmt })}
        onResolveRobber={onResolveRobber}
        turnStartedAt={turnStartedAt}
      />
      <Chat game={game} onSend={(text) => socket.emit('chat', text)} />
      {myDiscard && myPlayer && (
        <div className="overlay">
          <div className="over-card glass">
            <h2>7 atıldı</h2>
            <p className="muted">{myDiscard.count} kaynak atmalısın</p>
            <div className="res-buttons">
              {RES_LIST.map((r) =>
                myPlayer.res[r] > 0 ? (
                  <button key={r} className="btn" onClick={() => socket.emit('discard', r)}>
                    {RES_EMOJI[r]} {RES_NAME[r]} ({myPlayer.res[r]})
                  </button>
                ) : null,
              )}
            </div>
          </div>
        </div>
      )}
      {game.phase === 'over' && (
        <div className="overlay">
          <div className="over-card glass">
            <div className="trophy">🏆</div>
            <h2>
              {game.winner ? (game.players.find((p) => p.id === game.winner)?.name ?? 'Kazanan') + ' kazandı' : 'Oyun sonlandırıldı'}
            </h2>
            <p className="muted">Sol üstteki menüden yeni oyun kurabilirsin.</p>
          </div>
        </div>
      )}
      {toast && <div className="toast">{toast.msg}</div>}
    </div>
  );
}
