import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { RES_LIST, buildBoard, placementOptions } from 'shared';
import type { DevCard, Game, Player, Res } from 'shared';
import Board from './components/Board';
import Chat from './components/Chat';
import Lobby from './components/Lobby';
import MapBuilder from './components/MapBuilder';
import OfferPanel from './components/OfferPanel';
import ResourceBar from './components/ResourceBar';
import Sidebar, { RES_EMOJI, RES_NAME, type BuildMode } from './components/Sidebar';
import { playGainFx, playStealFx } from './gainFx';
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
  const [kicked, setKicked] = useState(false);

  useEffect(() => {
    const onConnect = () => setMe(socket.id ?? '');
    const onState = (state: Game) => setGame(state);
    const onError = (msg: string) => {
      setToast({ msg });
      sfx('error');
    };
    const onKicked = () => {
      setKicked(true);
      setToast({ msg: 'Odadan atıldın.' });
    };

    socket.on('connect', onConnect);
    socket.on('state', onState);
    socket.on('error', onError);
    socket.on('kicked', onKicked);
    if (socket.connected) setMe(socket.id ?? '');

    return () => {
      socket.off('connect', onConnect);
      socket.off('state', onState);
      socket.off('error', onError);
      socket.off('kicked', onKicked);
    };
  }, [socket]);

  // Ses, tarayicinin kilitledigi AudioContext'i ilk tiklama/hareketle acar.
  useEffect(() => {
    const unlock = () => initAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  const prevGame = useRef<Game | null>(null);
  const lastLogKey = useRef('');
  useEffect(() => {
    const prev = prevGame.current;
    prevGame.current = game;
    if (!game) return;
    const last = game.log[game.log.length - 1];
    const logKey = last ? `${game.log.length}|${last.chat ? 1 : 0}|${last.pid ?? ''}|${last.text}` : '';
    if (!prev) {
      lastLogKey.current = logKey;
      return;
    }
    if (logKey !== lastLogKey.current) {
      lastLogKey.current = logKey;
      // Sohbet bildirimi yalniz baska oyuncunun mesajinda calar; server logu sessizdir.
      if (last?.chat && last.pid !== me) sfx('chat');
    }
    const pid = game.phase === 'setup' ? game.setupOrder[game.setupStep] : game.turnOrder[game.turn];
    const prevPid = prev.phase === 'setup' ? prev.setupOrder[prev.setupStep] : prev.turnOrder[prev.turn];
    if (game.phase === 'over' && prev.phase !== 'over') {
      sfx('win');
      return;
    }
    if (game.dice && JSON.stringify(game.dice) !== JSON.stringify(prev.dice)) {
      sfx('dice');
      if (game.phase === 'play' && game.dice[0] + game.dice[1] !== 7) playGainFx(prev, game);
    }
    if (game.robber !== prev.robber) playStealFx(prev, game);
    if (pid !== prevPid && pid === me) sfx('turn');
    const built = (s: Game) =>
      Object.values(s.edges).filter((o) => o === me).length +
      Object.values(s.vertices).filter((b) => b.owner === me).length;
    if (built(game) > built(prev)) sfx('build');
    const cards = (s: Game) => {
      const p = s.players.find((x) => x.id === me);
      return p ? RES_LIST.reduce((n, r) => n + p.res[r], 0) : 0;
    };
    const devs = (s: Game) => s.players.find((x) => x.id === me)?.dev.length ?? 0;
    // Kaynak ve gelisim karti artisi ayni guncellemede tek ses uretsin.
    if (cards(game) > cards(prev) || devs(game) > devs(prev)) sfx('card');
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
  const kickPlayer = (id: string) => {
    const target = game.players.find((p) => p.id === id);
    if (!target) return;
    if (!window.confirm(target.name + ' odadan atılsın mı?')) return;
    socket.emit('kick', id);
  };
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
    if (!(game.freeRoads > 1)) setMode(null);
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

  const onPlayDev = (card: DevCard, res?: Res) => {
    socket.emit('playDev', { card, res });
    if (card === 'road') setMode('road');
  };

  if (game.phase === 'lobby') {
    return (
      <>
        <Lobby
          players={game.players}
          me={me}
          settings={game.settings}
          onSettings={(patch) => socket.emit('updateSettings', patch)}
          onJoin={(name) => socket.emit('join', name)}
          onStart={() => socket.emit('start')}
          onEditMap={() => setBuilderOpen(true)}
          onKick={kickPlayer}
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
      <ResourceBar game={game} me={me} />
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
        onBuyDev={() => socket.emit('buyDev')}
        onPlayDev={onPlayDev}
        onKick={kickPlayer}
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
      {(game.phase === 'setup' || game.phase === 'play') &&
        kicked &&
        !game.players.some((p) => p.id === me) && (
        <div className="overlay">
          <div className="over-card glass">
            <h2>Odadan atıldın</h2>
            <p className="muted">Bu oyunu izleyici olarak takip edebilirsin.</p>
            <button type="button" className="btn primary" onClick={() => setKicked(false)}>
              İzle
            </button>
          </div>
        </div>
      )}
      {toast && <div className="toast">{toast.msg}</div>}
    </div>
  );
}
