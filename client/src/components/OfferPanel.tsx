import type { Game } from 'shared';
import { RES_EMOJI, RES_NAME } from './Sidebar';

type Props = {
  game: Game;
  me: string;
  onCancel: () => void;
  onAccept: () => void;
  onPick: (pid: string) => void;
};

export default function OfferPanel({ game, me, onCancel, onAccept, onPick }: Props) {
  const offer = game.offer;
  if (!offer) return null;
  const from = game.players.find((p) => p.id === offer.from);
  if (!from) return null;
  const mine = offer.from === me;

  return (
    <aside className="offer-panel glass" aria-label="Açık takas teklifi">
      <div className="section-title">Takas teklifi</div>
      <div className="offer-from">
        <span className="dot" style={{ background: from.color }} /> <b>{from.name}</b> teklif ediyor
      </div>
      <div
        className="offer-deal"
        aria-label={`${from.name} veriyor: ${offer.giveAmt} ${RES_NAME[offer.give]}; istiyor: ${offer.wantAmt} ${RES_NAME[offer.want]}`}
      >
        <div className="offer-side give">
          <span className="offer-label">Veriyor</span>
          <span className="offer-res">
            {offer.giveAmt} {RES_EMOJI[offer.give]} {RES_NAME[offer.give]}
          </span>
        </div>
        <span className="offer-swap" aria-hidden="true">⇄</span>
        <div className="offer-side want">
          <span className="offer-label">İstiyor</span>
          <span className="offer-res">
            {offer.wantAmt} {RES_EMOJI[offer.want]} {RES_NAME[offer.want]}
          </span>
        </div>
      </div>
      <div className="offer-list">
        {game.players
          .filter((p) => p.id !== offer.from)
          .map((p) => {
            const accepted = offer.accepts.includes(p.id);
            if (mine) {
              return (
                <button
                  key={p.id}
                  className={'btn offer-btn' + (accepted ? ' accept' : '')}
                  disabled={!accepted}
                  onClick={() => onPick(p.id)}
                >
                  <span className="dot" style={{ background: p.color }} /> {p.name}
                  {accepted ? ' — Seç' : ' — Bekliyor'}
                </button>
              );
            }
            if (p.id === me) {
              const canAccept = p.res[offer.want] >= offer.wantAmt;
              return (
                <button
                  key={p.id}
                  className="btn offer-btn accept"
                  disabled={accepted || !canAccept}
                  title={canAccept ? 'Teklifi kabul et' : 'Bu teklif için yeterli kaynağın yok'}
                  onClick={onAccept}
                >
                  {accepted ? 'Kabul ettin' : 'Kabul et'}
                </button>
              );
            }
            return (
              <div key={p.id} className="muted offer-wait">
                {p.name}: {accepted ? 'kabul etti' : 'bekliyor'}
              </div>
            );
          })}
      </div>
      {mine && (
        <button className="btn full" onClick={onCancel}>
          Teklifi iptal et
        </button>
      )}
    </aside>
  );
}
