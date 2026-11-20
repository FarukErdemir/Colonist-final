import { useEffect, useState } from 'react';
import {
  DEV_COST,
  KNIGHT_BONUS_NEED,
  KNIGHT_BONUS_VP,
  RES_LIST,
  buildBoard,
  longestRoadHolder,
  mostBuildingsHolder,
  portRatio,
  vpOf,
} from 'shared';
import type { DevCard, Game, Player, Res } from 'shared';

export type BuildMode = 'road' | 'settlement' | 'city';

export const RES_NAME: Record<Res, string> = {
  wood: 'Odun',
  brick: 'Tuğla',
  sheep: 'Koyun',
  wheat: 'Buğday',
  ore: 'Cevher',
};

export const RES_EMOJI: Record<Res, string> = {
  wood: '🌲', // 🪵 (U+1FAB5) eski Windows emoji setinde yok; 🌲 her yerde var
  brick: '🧱',
  sheep: '🐑',
  wheat: '🌾',
  ore: '⛏️',
};

const BUILD_LABEL: Record<BuildMode, string> = {
  road: 'Yol',
  settlement: 'Yerleşim',
  city: 'Şehir',
};

const BUILD_COST: Record<BuildMode, string> = {
  road: '1 Odun + 1 Tuğla',
  settlement: '1 Odun + 1 Tuğla + 1 Koyun + 1 Buğday',
  city: '2 Buğday + 3 Cevher',
};

const BUILD_MODES: BuildMode[] = ['road', 'settlement', 'city'];

const DEV_INFO: Record<DevCard, { label: string; emoji: string; desc: string }> = {
  knight: { label: 'Şövalye', emoji: '⚔️', desc: 'Haydudu taşı ve 1 kaynak çal.' },
  road: { label: 'Yol İnşası', emoji: '🛣️', desc: '2 ücretsiz yol koy.' },
  plenty: { label: 'Bol Kazanç', emoji: '🎁', desc: 'Seçtiğin kaynaktan 2 al.' },
  monopoly: { label: 'Tekel', emoji: '💎', desc: 'Seçtiğin kaynağın tümünü al.' },
  vp: { label: 'Zafer Puanı', emoji: '🏆', desc: 'Otomatik +1 VP.' },
};

const DEV_COST_TEXT = '1 Koyun + 1 Buğday + 1 Cevher';

const clampAmt = (value: string) => Math.min(19, Math.max(1, Number(value) || 1));

type Props = {
  game: Game;
  me: string;
  myTurn: boolean;
  mode: BuildMode | null;
  onMode: (mode: BuildMode | null) => void;
  robberHex: string | null;
  victims: Player[];
  onRoll: () => void;
  onEndTurn: () => void;
  onTrade: (from: Res, to: Res) => void;
  onOffer: (give: Res, giveAmt: number, want: Res, wantAmt: number) => void;
  onResolveRobber: (victimId: string) => void;
  onBuyDev: () => void;
  onPlayDev: (card: DevCard, res?: Res) => void;
  onKick: (id: string) => void;
  turnStartedAt: number;
};

export default function Sidebar({
  game,
  me,
  myTurn,
  mode,
  onMode,
  robberHex,
  victims,
  onRoll,
  onEndTurn,
  onTrade,
  onOffer,
  onResolveRobber,
  onBuyDev,
  onPlayDev,
  onKick,
  turnStartedAt,
}: Props) {
  const [from, setFrom] = useState<Res>('wood');
  const [to, setTo] = useState<Res>('brick');
  const [giveAmt, setGiveAmt] = useState(1);
  const [wantAmt, setWantAmt] = useState(1);
  const [tradeTab, setTradeTab] = useState<'bank' | 'player'>('bank');
  const [pick, setPick] = useState<'plenty' | 'monopoly' | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const elapsed = Math.max(0, Math.floor((now - turnStartedAt) / 1000));
  const clock = String(Math.floor(elapsed / 60)).padStart(2, '0') + ':' + String(elapsed % 60).padStart(2, '0');

  const currentId = game.phase === 'setup' ? game.setupOrder[game.setupStep] : game.turnOrder[game.turn];
  const myIdx = game.turnOrder.indexOf(me);
  const orderedPlayers =
    myIdx > 0
      ? [...game.turnOrder.slice(myIdx), ...game.turnOrder.slice(0, myIdx)].flatMap((id) =>
          game.players.filter((p) => p.id === id),
        )
      : game.players;
  const currentPlayer = game.players.find((p) => p.id === currentId);
  const myPlayer = game.players.find((p) => p.id === me);
  const pendingDiscards = game.discards
    .map((d) => `${game.players.find((p) => p.id === d.pid)?.name ?? '?'} (${d.count})`)
    .join(', ');
  const phaseLabel = game.phase === 'setup' ? 'Kurulum' : game.phase === 'over' ? 'Bitti' : 'Oyun';

  const canAct = myTurn && game.phase === 'play' && !game.mustMoveRobber && game.discards.length === 0;
  const canRoll = canAct && game.dice === null && game.discards.length === 0;
  const canEnd = canAct && game.dice !== null && game.discards.length === 0;
  const board = buildBoard(game.hexes);
  const tradeRatio = myPlayer ? portRatio(board, game.ports, game.vertices, me, from) : 4;
  const tradeOk = canAct && from !== to && (myPlayer?.res[from] ?? 0) >= tradeRatio;
  const canBuy =
    canAct &&
    !!myPlayer &&
    game.deck.length > 0 &&
    (Object.entries(DEV_COST) as [Res, number][]).every(([r, n]) => (myPlayer.res[r] ?? 0) >= n);
  const offerOk =
    game.phase === 'play' &&
    !game.offer &&
    from !== to &&
    giveAmt >= 1 &&
    wantAmt >= 1 &&
    (myPlayer?.res[from] ?? 0) >= giveAmt;

  const roadHolder = longestRoadHolder(
    board,
    game.edges,
    game.vertices,
    game.players.map((p) => p.id),
  );
  const mostHolder =
    game.phase !== 'setup' && game.settings.mostBuildings ? mostBuildingsHolder(game) : undefined;

  const piecesOf = (pid: string) => {
    let roads = 15;
    let settlements = 5;
    let cities = 4;
    for (const owner of Object.values(game.edges)) if (owner === pid) roads -= 1;
    for (const b of Object.values(game.vertices)) {
      if (b.owner !== pid) continue;
      if (b.city) cities -= 1;
      else settlements -= 1;
    }
    return { roads, settlements, cities };
  };

  const pieces = piecesOf(me);
  const leftOf: Record<BuildMode, number> = {
    road: pieces.roads,
    settlement: pieces.settlements,
    city: pieces.cities,
  };
  const myDev = myPlayer?.dev ?? [];

  useEffect(() => {
    if (!canAct) setPick(null);
  }, [canAct]);

  return (
    <aside className="sidebar glass">
      <header className="side-head">
        <div className="phase-row">
          <span className="chip phase">{phaseLabel}</span>
          {currentPlayer && (
            <span className="turn">
              Sıra: <b>{currentPlayer.name}</b>
            </span>
          )}
          <span className="turn-clock" title="Tur süresi">
            {clock}
          </span>
        </div>
      </header>

      {game.phase === 'setup' && (
        <div className="hint">
          {game.setupAwaiting === 'settlement' ? 'Bir köşeye yerleşim kur' : 'Yerleşime komşu bir kenara yol kur'}
        </div>
      )}
      {game.phase === 'play' && myTurn && game.freeRoads > 0 && (
        <div className="hint">{game.freeRoads} ücretsiz yol hakkın var: yola tıkla</div>
      )}
      {game.mustMoveRobber && myTurn && (
        <div className="hint warn">
          {game.discards.length > 0
            ? `Haydut için önce kaynak atılmalı: ${pendingDiscards}`
            : 'Haydudu taşımak için bir altıgen seç'}
        </div>
      )}

      <section className="section">
        {game.dice ? (
          <div className="dice-total">
            {game.dice[0]} + {game.dice[1]} = {game.dice[0] + game.dice[1]}
          </div>
        ) : (
          <div className="muted">Henüz atılmadı.</div>
        )}
        {game.phase === 'play' && !game.dice && (
          <button className="btn primary full" onClick={onRoll} disabled={!canRoll}>
            Zar at
          </button>
        )}
        {canEnd && (
          <button className="btn primary full" onClick={onEndTurn}>
            Turu bitir
          </button>
        )}
      </section>

      {robberHex && victims.length > 1 && (
        <section className="section">
          <div className="section-title">Haydut için kurban seç</div>
          <div className="res-buttons">
            {victims.map((p) => (
              <button key={p.id} className="btn" onClick={() => onResolveRobber(p.id)}>
                {p.name}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-title">İnşa</div>
        <div className="build-row">
          {BUILD_MODES.map((kind) => (
            <button
              key={kind}
              className={'btn build-btn' + (mode === kind ? ' active' : '')}
              title={`${BUILD_LABEL[kind]} — ${BUILD_COST[kind]}`}
              disabled={!canAct}
              onClick={() => onMode(mode === kind ? null : kind)}
            >
              {BUILD_LABEL[kind]}
              <span className="build-left">{leftOf[kind]}</span>
            </button>
          ))}
          <button
            className="btn build-btn"
            title={`Güç Kartı — ${DEV_COST_TEXT}`}
            disabled={!canBuy}
            onClick={onBuyDev}
          >
            Güç Kartı
            <span className="build-left">🎴 {myDev.length}</span>
          </button>
        </div>
      </section>

      <section className="section">
        <div className="section-title">Güç Kartları</div>
        {myDev.length === 0 ? (
          <p className="muted">Henüz güç kartın yok.</p>
        ) : (
          <div className="dev-hand">
            {myDev.map((card, i) => {
              const info = DEV_INFO[card];
              const playable = canAct && card !== 'vp';
              return (
                <button
                  key={card + ':' + i}
                  className="btn dev-card"
                  title={info.desc}
                  disabled={!playable}
                  onClick={() => {
                    if (card === 'plenty' || card === 'monopoly') setPick(card);
                    else onPlayDev(card);
                  }}
                >
                  <span className="dev-emoji">{info.emoji}</span>
                  <span>{info.label}</span>
                </button>
              );
            })}
          </div>
        )}
        {pick && (
          <div className="dev-pick">
            <div className="muted">{DEV_INFO[pick].label}: kaynak seç</div>
            <div className="res-buttons">
              {RES_LIST.map((r) => (
                <button
                  key={r}
                  className="btn"
                  onClick={() => {
                    onPlayDev(pick, r);
                    setPick(null);
                  }}
                >
                  {RES_EMOJI[r]} {RES_NAME[r]}
                </button>
              ))}
              <button className="btn" onClick={() => setPick(null)}>
                Vazgeç
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="section">
        <div className="tab-row">
          <button
            className={'btn tab' + (tradeTab === 'bank' ? ' active' : '')}
            onClick={() => setTradeTab('bank')}
          >
            Banka
          </button>
          <button
            className={'btn tab' + (tradeTab === 'player' ? ' active' : '')}
            onClick={() => setTradeTab('player')}
          >
            Takas
          </button>
        </div>
        {tradeTab === 'bank' ? (
          <>
            <div className="trade-row">
              <select value={from} onChange={(e) => setFrom(e.target.value as Res)} aria-label="Verilen kaynak">
                {RES_LIST.map((r) => (
                  <option key={r} value={r}>
                    {RES_NAME[r]}
                  </option>
                ))}
              </select>
              <span className="arrow">→</span>
              <select value={to} onChange={(e) => setTo(e.target.value as Res)} aria-label="Alınan kaynak">
                {RES_LIST.map((r) => (
                  <option key={r} value={r}>
                    {RES_NAME[r]}
                  </option>
                ))}
              </select>
            </div>
            <button className="btn" onClick={() => onTrade(from, to)} disabled={!tradeOk}>
              {tradeRatio}:1
            </button>
          </>
        ) : (
          <>
            <div className="trade-row">
              <div className="trade-side">
                <select value={from} onChange={(e) => setFrom(e.target.value as Res)} aria-label="Verilen kaynak">
                  {RES_LIST.map((r) => (
                    <option key={r} value={r}>
                      {RES_NAME[r]}
                    </option>
                  ))}
                </select>
                <input
                  className="amt"
                  type="number"
                  min={1}
                  max={19}
                  value={giveAmt}
                  onChange={(e) => setGiveAmt(clampAmt(e.target.value))}
                  aria-label="Verilecek miktar"
                />
              </div>
              <span className="arrow">→</span>
              <div className="trade-side">
                <select value={to} onChange={(e) => setTo(e.target.value as Res)} aria-label="İstenen kaynak">
                  {RES_LIST.map((r) => (
                    <option key={r} value={r}>
                      {RES_NAME[r]}
                    </option>
                  ))}
                </select>
                <input
                  className="amt"
                  type="number"
                  min={1}
                  max={19}
                  value={wantAmt}
                  onChange={(e) => setWantAmt(clampAmt(e.target.value))}
                  aria-label="İstenen miktar"
                />
              </div>
            </div>
            <button className="btn" onClick={() => onOffer(from, giveAmt, to, wantAmt)} disabled={!offerOk}>
              Teklif
            </button>
            {game.offer && <div className="muted">Açık bir teklif var; kapanmadan yeni teklif verilemez.</div>}
          </>
        )}
      </section>

      <section className="section">
        <div className="res-chips">
          {RES_LIST.map((r) => (
            <span key={r} className="chip res-chip" title={RES_NAME[r]}>
              <span>{RES_EMOJI[r]}</span>
              {game.bank[r]}
            </span>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="players">
          {orderedPlayers.map((p) => (
            <div
              key={p.id}
              data-player-id={p.id === me ? undefined : p.id}
              className={'player-card' + (p.id === currentId ? ' active' : '')}
            >
              <div className="player-head">
                <span className="dot" style={{ background: p.color }} />
                <span className="pname">
                  {p.name}
                  {p.id === me ? ' (sen)' : ''}
                </span>
                <span className="vp">{vpOf(game, p.id)} VP</span>
                {p.id !== me && (
                  <button
                    type="button"
                    className="kick-btn"
                    aria-label={p.name + ' oyuncusunu at'}
                    onClick={() => onKick(p.id)}
                  >
                    At
                  </button>
                )}
              </div>
              {roadHolder === p.id && game.settings.longestRoadVp > 0 && (
                <span className="road-badge">🛣 En Uzun Yol +{game.settings.longestRoadVp}</span>
              )}
              {mostHolder === p.id && (
                <span className="road-badge">🏘 En Fazla Bina +{game.settings.mostBuildingsVp}</span>
              )}
              {game.settings.knightBonus && p.knights >= KNIGHT_BONUS_NEED && (
                <span className="road-badge">⚔️ Şövalye +{KNIGHT_BONUS_VP}</span>
              )}
              {p.id !== me && (
                <div className="res-chips">
                  <span className="chip res-chip" title="Kaynak kartı sayısı">
                    🎴 {RES_LIST.reduce((sum, r) => sum + p.res[r], 0)}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </aside>
  );
}
