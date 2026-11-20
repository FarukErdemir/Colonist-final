import { useState } from 'react';
import type { GameSettings, Player } from 'shared';
import Settings from './Settings';

type Props = {
  players: Player[];
  me: string;
  settings: GameSettings;
  onJoin: (name: string) => void;
  onStart: () => void;
  onEditMap: () => void;
  onKick: (id: string) => void;
  onSettings: (patch: Partial<GameSettings>) => void;
};

export default function Lobby({ players, me, settings, onJoin, onStart, onEditMap, onKick, onSettings }: Props) {
  const [name, setName] = useState('');
  const [tab, setTab] = useState<'lobby' | 'settings'>('lobby');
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

        <div className="tab-row lobby-tabs">
          <button className={'btn tab' + (tab === 'lobby' ? ' active' : '')} onClick={() => setTab('lobby')}>
            👥 Lobi
          </button>
          <button className={'btn tab' + (tab === 'settings' ? ' active' : '')} onClick={() => setTab('settings')}>
            ⚙️ Oyun Ayarları
          </button>
        </div>

        {tab === 'lobby' ? (
          <>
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
          </>
        ) : (
          <Settings settings={settings} disabled={!joined} onSave={onSettings} />
        )}

        <button className="btn primary full" onClick={onStart} disabled={!joined || players.length < 2}>
          Oyunu Başlat
        </button>
        {!joined && <p className="muted">Başlamak için önce katıl.</p>}
        {joined && players.length < 2 && <p className="muted">En az 2 oyuncu gerekli.</p>}
      </div>
    </div>
  );
}
