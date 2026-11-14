import { useState } from 'react';
import type { Player } from 'shared';

type Props = {
  players: Player[];
  me: string;
  onJoin: (name: string) => void;
  onStart: () => void;
  onEditMap: () => void;
  onKick: (id: string) => void;
};

export default function Lobby({ players, me, onJoin, onStart, onEditMap, onKick }: Props) {
  const [name, setName] = useState('');
  const joined = players.find((p) => p.id === me);

  return (
    <div className="lobby">
      <div className="lobby-card glass">
        <h1 className="brand">COLONIST</h1>
        <p className="tagline">Yerleşim kur, yol bağla, adayı yönet.</p>

        {joined ? (
          <div className="joined">
            Katıldın: <b>{joined.name}</b>
          </div>
        ) : (
          <form
            className="join-row"
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = name.trim();
              if (trimmed) onJoin(trimmed);
            }}
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Adın"
              maxLength={16}
              aria-label="Oyuncu adı"
            />
            <button className="btn primary" type="submit" disabled={!name.trim()}>
              Katıl
            </button>
          </form>
        )}

        <div className="section">
          <div className="section-title">Oyuncular ({players.length})</div>
          <div className="lobby-players">
            {players.length === 0 && <p className="muted">Henüz kimse katılmadı.</p>}
            {players.map((p) => (
              <div key={p.id} className="lobby-player">
                <span className="dot" style={{ background: p.color }} />
                <span className="pname">
                  {p.name}
                  {p.id === me ? ' (sen)' : ''}
                </span>
                {joined && p.id !== me && (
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
            ))}
          </div>
        </div>

        <button className="btn full" onClick={onEditMap} disabled={!joined}>
          🗺️ Harita Düzenle
        </button>

        <button className="btn primary full" onClick={onStart} disabled={!joined || players.length < 2}>
          Oyunu Başlat
        </button>
        {!joined && <p className="muted">Başlamak için önce katıl.</p>}
        {joined && players.length < 2 && <p className="muted">En az 2 oyuncu gerekli.</p>}
      </div>
    </div>
  );
}
