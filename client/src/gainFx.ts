import { RES_LIST, buildBoard } from 'shared';
import type { Game, Res } from 'shared';
import { RES_EMOJI } from './components/Sidebar';
import './gainFx.css';

const DUR = 760;
const STAGGER = 60;
// kisa yol: cok kart gelirse kademe kisaltilir, toplam animasyon 1 sn'yi gecmez
const MAX_TOTAL = 1000;

export function playGainFx(prev: Game, game: Game): void {
  if (!game.dice) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const svg = document.querySelector<SVGSVGElement>('svg.board');
  const m = svg?.getScreenCTM();
  if (!svg || !m) return;

  const total = game.dice[0] + game.dice[1];
  const board = buildBoard(game.hexes);
  const originOf = (pid: string, res: Res): DOMPoint | null => {
    const hex = game.hexes.find(
      (h) =>
        h.res === res &&
        h.num === total &&
        h.id !== game.robber &&
        (board.hexVertices[h.id] ?? []).some((vid) => game.vertices[vid]?.owner === pid),
    );
    return hex ? new DOMPoint(hex.cx, hex.cy).matrixTransform(m) : null;
  };

  let i = 0;
  for (const p of game.players) {
    const before = prev.players.find((x) => x.id === p.id);
    const target = document.querySelector('[data-player-id="' + p.id + '"]');
    if (!before || !target) continue;
    const rect = target.getBoundingClientRect();
    const toX = rect.left + rect.width / 2;
    const toY = rect.top + rect.height / 2;
    for (const res of RES_LIST) {
      const gain = p.res[res] - before.res[res];
      if (gain <= 0) continue;
      const from = originOf(p.id, res);
      if (!from) continue;
      for (let n = 0; n < gain; n++) {
        fly(RES_EMOJI[res], from, toX, toY, Math.min(i++ * STAGGER, MAX_TOTAL - DUR));
      }
    }
  }
}

function fly(emoji: string, from: DOMPoint, toX: number, toY: number, delay: number): void {
  const el = document.createElement('span');
  el.className = 'gain-fly';
  el.textContent = emoji;
  el.setAttribute('aria-hidden', 'true');
  el.style.left = from.x + 'px';
  el.style.top = from.y + 'px';
  document.body.append(el);
  const dx = toX - from.x;
  const dy = toY - from.y;
  const anim = el.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.85)', opacity: 0 },
      { opacity: 1, offset: 0.15 },
      {
        transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(1.12)',
        opacity: 0,
      },
    ],
    { duration: DUR, delay, easing: 'ease-in-out', fill: 'backwards' },
  );
  anim.onfinish = () => el.remove();
}
