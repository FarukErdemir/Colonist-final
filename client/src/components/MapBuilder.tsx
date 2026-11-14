import { useState } from 'react';
import { MAX_HEXES, NUMBERS, RES_LIST } from 'shared';
import type { Game, HexRes, Res } from 'shared';
import Board from './Board';
import { RES_EMOJI, RES_NAME } from './Sidebar';

type PortBrush = { ratio: 2; res: Res } | { ratio: 3 };

type Props = {
  game: Game;
  onAdd: (q: number, r: number, res: HexRes, num: number | null) => void;
  onPaint: (hexId: string, brush: { res: HexRes } | { num: number }) => void;
  onRemove: (hexId: string) => void;
  onAddPort: (edgeId: string, port: PortBrush) => void;
  onRemovePort: (edgeId: string) => void;
  onRandom: () => void;
  onReset: () => void;
  onClose: () => void;
};

export default function MapBuilder({ game, onAdd, onPaint, onRemove, onAddPort, onRemovePort, onRandom, onReset, onClose }: Props) {
  const [terrain, setTerrain] = useState<HexRes>('wood');
  const [num, setNum] = useState(8);
  const [kind, setKind] = useState<'res' | 'num' | 'erase'>('res');
  const [portBrush, setPortBrush] = useState<PortBrush | null>(null);

  const handleHex = (hid: string) => {
    if (kind === 'erase') return onRemove(hid);
    if (kind === 'num') return onPaint(hid, { num });
    onPaint(hid, { res: terrain });
  };

  const handleAdd = (q: number, r: number) => {
    if (kind === 'erase') return;
    onAdd(q, r, terrain, terrain === 'desert' ? null : num);
  };

  const handlePort = (edgeId: string, remove: boolean) => {
    if (remove) return onRemovePort(edgeId);
    if (portBrush) onAddPort(edgeId, portBrush);
  };

  return (
    <div className="builder">
      <header className="builder-head glass">
        <div>
          <div className="builder-title">🗺️ Harita Yapıcı</div>
          <p className="muted">Boş kareye tıkla: hex ekle · Hex'e tıkla: boya/sil · Sürükle: gez</p>
        </div>
        <div className="builder-actions">
          <span className="builder-count">{game.hexes.length} / {MAX_HEXES} hex</span>
          <button className="btn" onClick={onRandom}>🎲 Rastgele</button>
          <button className="btn" onClick={onReset}>↺ Varsayılan</button>
          <button className="btn primary" onClick={onClose}>Bitti</button>
        </div>
      </header>
      <main className="board-area builder-board">
        <Board game={game} editing onHex={handleHex} onAddHex={handleAdd} onPort={handlePort} onEdge={() => {}} onVertex={() => {}} />
      </main>
      <footer className="builder-palette glass">
        <div className="palette-row">
          <span className="palette-label">Tür</span>
          {[...RES_LIST, 'desert' as HexRes].map((r) => (
            <button
              key={r}
              className={'btn palette-btn' + (kind === 'res' && terrain === r ? ' active' : '')}
              title={r === 'desert' ? 'Çöl' : RES_NAME[r]}
              onClick={() => {
                setTerrain(r);
                setKind('res');
                setPortBrush(null);
              }}
            >
              {r === 'desert' ? '🏜️' : RES_EMOJI[r]}
            </button>
          ))}
          <button
            className={'btn palette-btn' + (kind === 'erase' ? ' active' : '')}
            title="Hex sil"
            onClick={() => {
              setKind('erase');
              setPortBrush(null);
            }}
          >
            🧹
          </button>
        </div>
        <div className="palette-row">
          <span className="palette-label">Sayı</span>
          {NUMBERS.map((n) => (
            <button
              key={n}
              className={'btn palette-btn' + (kind === 'num' && num === n ? ' active' : '')}
              onClick={() => {
                setNum(n);
                setKind('num');
                setPortBrush(null);
              }}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="palette-row">
          <span className="palette-label">Liman</span>
          <button
            className={'btn palette-btn' + (portBrush?.ratio === 3 ? ' active' : '')}
            title="Genel 3:1 liman"
            onClick={() => setPortBrush(portBrush?.ratio === 3 ? null : { ratio: 3 })}
          >
            3:1
          </button>
          {RES_LIST.map((r) => {
            const active = portBrush?.ratio === 2 && portBrush.res === r;
            return (
              <button
                key={r}
                className={'btn palette-btn' + (active ? ' active' : '')}
                title={'2:1 ' + RES_NAME[r]}
                onClick={() => setPortBrush(active ? null : { ratio: 2, res: r })}
              >
                2:1 {RES_EMOJI[r]}
              </button>
            );
          })}
        </div>
        <p className="muted builder-hint">
          Liman türü seç, kıyı kenarına tıkla (sınır yok). Liman rozetine tıkla: kaldır. Çöl sayı almaz. Bitince “Bitti”ye bas.
        </p>
      </footer>
    </div>
  );
}
