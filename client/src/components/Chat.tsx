import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Game } from 'shared';

export default function Chat({ game, onSend }: { game: Game; onSend: (text: string) => void }) {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [game.log.length]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    onSend(body);
    setText('');
  };

  return (
    <div className="chat glass">
      <ul className="log" ref={listRef}>
        {game.log.length === 0 && <li className="muted">Henüz kayıt yok.</li>}
        {game.log.map((entry, i) => {
          const color = entry.pid ? (game.players.find((p) => p.id === entry.pid)?.color ?? '#64748b') : null;
          if (!entry.chat) {
            return (
              <li key={i} className="server">
                <span className="log-who">server</span>
                {color && <span className="log-dot" style={{ background: color }} />}
                {entry.text}
              </li>
            );
          }
          const c = color ?? '#64748b';
          return (
            <li key={i} className="player" style={{ background: c + '22', borderLeftColor: c }}>
              <span className="log-dot" style={{ background: c }} />
              {entry.text}
            </li>
          );
        })}
      </ul>
      <form className="chat-form" onSubmit={submit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          placeholder="Mesaj yaz..."
          aria-label="Sohbet mesajı"
        />
        <button className="btn" type="submit" disabled={!text.trim()}>
          Gönder
        </button>
      </form>
    </div>
  );
}
