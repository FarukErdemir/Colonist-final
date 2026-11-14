import { RES_LIST } from 'shared';
import type { Game } from 'shared';
import { RES_NAME, RES_EMOJI } from './Sidebar';
import '../resourceBar.css';

export default function ResourceBar({ game, me }: { game: Game; me: string }) {
  const player = game.players.find((p) => p.id === me);
  if (!player || game.phase === 'lobby') return null;

  return (
    <aside className="resource-bar glass" aria-label="Kaynakların" data-player-id={player.id}>
      {RES_LIST.map((r) => (
        <div
          key={r}
          className="resource-card"
          title={RES_NAME[r] + ': ' + player.res[r]}
          aria-label={RES_NAME[r] + ': ' + player.res[r]}
        >
          <span className="resource-emoji" aria-hidden="true">
            {RES_EMOJI[r]}
          </span>
          <span className="resource-count">{player.res[r]}</span>
        </div>
      ))}
    </aside>
  );
}
