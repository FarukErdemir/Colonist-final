import { RES_LIST, buildBoard } from 'shared';
import type { Game, Player, Res } from 'shared';
import { RES_EMOJI } from './components/Sidebar';
import './gainFx.css';

const DUR = 2280;
const STAGGER = 180;
// kisa yol: cok kart gelirse kademe kisaltilir, toplam animasyon 3 sn'yi gecmez
const MAX_TOTAL = 3000;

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

export function playStealFx(prev: Game, game: Game): void {
  if (game.robber === prev.robber) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const total = (p: Player): number => RES_LIST.reduce((n, r) => n + p.res[r], 0);
  const deltas = game.players.flatMap((p) => {
    const before = prev.players.find((x) => x.id === p.id);
    return before ? [{ id: p.id, delta: total(p) - total(before) }] : [];
  });
  const donors = deltas.filter((d) => d.delta < 0);
  const receivers = deltas.filter((d) => d.delta > 0);
  if (donors.length !== 1 || receivers.length !== 1 || donors[0].id === receivers[0].id) return;
  const center = (id: string): DOMPoint | null => {
    const el = document.querySelector<HTMLElement>('[data-player-id="' + id + '"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return new DOMPoint(r.left + r.width / 2, r.top + r.height / 2);
  };
  const from = center(donors[0].id);
  const to = center(receivers[0].id);
  if (!from || !to) return;
  fly('🎴', from, to.x, to.y, 0);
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
