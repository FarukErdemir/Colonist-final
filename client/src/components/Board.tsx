import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BOARD_VIEW, CANDIDATE_CELLS, boardView, buildBoard, hexCenter, hexCorners, hexId } from 'shared';
import type { Game, Placement } from 'shared';
import '../diceFlash.css';
import { RES_EMOJI } from './Sidebar';

type Props = {
  game: Game;
  onHex: (hexId: string) => void;
  onEdge: (edgeId: string) => void;
  onVertex: (vertexId: string) => void;
  editing?: boolean;
  onAddHex?: (q: number, r: number) => void;
  onPort?: (edgeId: string, remove: boolean) => void;
  placement?: Placement | null;
};

const housePoints = (x: number, y: number) =>
  `${x - 9},${y + 8} ${x - 9},${y - 2} ${x},${y - 10} ${x + 9},${y - 2} ${x + 9},${y + 8}`;

// Sayı taşının altındaki olasılık noktaları: 2/12 -> 1 ... 6/8 -> 5.
const pips = (n: number) => 6 - Math.abs(7 - n);

const PIP_LAYOUT: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [
    [-3.4, 0],
    [3.4, 0],
  ],
  3: [
    [0, -3.6],
    [-3.6, 3.4],
    [3.6, 3.4],
  ],
  4: [
    [-3.2, -3.2],
    [3.2, -3.2],
    [-3.2, 3.2],
    [3.2, 3.2],
  ],
  5: [
    [-3.8, -3.8],
    [3.8, -3.8],
    [-3.8, 3.8],
    [3.8, 3.8],
    [0, 0],
  ],
};

const cityPoints = (x: number, y: number) =>
  `${x - 13},${y + 9} ${x - 13},${y - 4} ${x - 7},${y - 4} ${x - 7},${y - 11} ${x},${y - 6} ${x + 7},${y - 11} ${x + 7},${y - 4} ${x + 13},${y - 4} ${x + 13},${y + 9}`;

const polyPoints = (cx: number, cy: number) =>
  hexCorners(cx, cy)
    .map((p) => `${p.x},${p.y}`)
    .join(' ');

export default function Board({ game, onHex, onEdge, onVertex, editing = false, onAddHex, onPort, placement }: Props) {
  const colorOf = (pid: string) => game.players.find((p) => p.id === pid)?.color ?? '#94a3b8';
  const board = useMemo(() => buildBoard(game.hexes), [game.hexes]);
  const robber = board.hexById[game.robber];
  // Zar atildiginda uretim yapan karolar; zar sifirlaninca (tur sonu) kendiliginden suser.
  const rolled = game.dice ? game.dice[0] + game.dice[1] : 0;
  const coastPath = board.edges
    .filter((e) => e.hexes.length === 1)
    .map((e) => {
      const a = board.vertexById[e.a];
      const b = board.vertexById[e.b];
      return a && b ? `M${a.x} ${a.y}L${b.x} ${b.y}` : '';
    })
    .join('');

  // Yapici tüm ızgarayı, oyun mevcut haritayı sığdırır.
  const fit = useMemo(() => (editing ? BOARD_VIEW : boardView(board)), [editing, board]);
  const [view, setView] = useState(fit);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; unit: number; moved: boolean } | null>(null);
  const moved = useRef(false);
  const MIN_W = BOARD_VIEW.w / 8;
  const MAX_W = BOARD_VIEW.w / 0.6;

  const zoomAt = useCallback((clientX: number, clientY: number, factor: number) => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    setView((v) => {
      const w = Math.min(MAX_W, Math.max(MIN_W, v.w / factor));
      const k = w / v.w;
      return { x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k, w, h: v.h * k };
    });
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 1 / 1.12);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const zoomCenter = (factor: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (r) zoomAt(r.left + r.width / 2, r.top + r.height / 2, factor);
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const m = svgRef.current?.getScreenCTM();
    if (!m) return;
    moved.current = false;
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, unit: m.a || 1, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 4) return;
      d.moved = true;
      moved.current = true;
      // Tutma yalnizca suruklerken: nokta tiklari kaybolmasin.
      svgRef.current?.setPointerCapture(e.pointerId);
    }
    setView((v) => ({ ...v, x: d.vx - dx / d.unit, y: d.vy - dy / d.unit }));
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drag.current?.moved) svgRef.current?.releasePointerCapture(e.pointerId);
    drag.current = null;
  };

  return (
    <>
    <svg
      ref={svgRef}
      className="board"
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      role="img"
      aria-label="Oyun tahtası"
      style={{ touchAction: 'none' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={(e) => {
        if (!moved.current) return;
        e.stopPropagation();
        moved.current = false;
      }}
    >
      <g className="coast" aria-hidden="true">
        <path className="coast-water" d={coastPath} />
        <path className="coast-sand" d={coastPath} />
      </g>

      <g className="hexes">
        {editing &&
          CANDIDATE_CELLS.filter((c) => !board.hexById[hexId(c.q, c.r)]).map((c) => {
            const { cx, cy } = hexCenter(c.q, c.r);
            return (
              <g key={'ghost-' + c.q + ',' + c.r} className="hex-ghost">
                <polygon className="hex-ghost-area" points={polyPoints(cx, cy)} onClick={() => onAddHex?.(c.q, c.r)} />
                <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" pointerEvents="none">
                  +
                </text>
              </g>
            );
          })}
        {board.hexes.map((h) => {
          const clickable = game.mustMoveRobber || editing;
          return (
            <g key={h.id}>
              <polygon
                className={'hex ' + h.res + (clickable ? ' clickable' : '')}
                points={polyPoints(h.cx, h.cy)}
                onClick={clickable ? () => onHex(h.id) : undefined}
              />
              {h.num === rolled && h.id !== game.robber && (
                <polygon className="hex-flash" points={polyPoints(h.cx, h.cy)} />
              )}
              {h.res !== 'desert' && (
                <text
                  className="hex-icon"
                  x={h.cx}
                  y={h.cy - 34}
                  textAnchor="middle"
                  dominantBaseline="central"
                  pointerEvents="none"
                >
                  {RES_EMOJI[h.res]}
                </text>
              )}
              {h.num !== null && (
                <g className={'token' + (h.num === 6 || h.num === 8 ? ' hot' : '')}>
                  <rect x={h.cx - 17} y={h.cy - 17} width={34} height={34} rx={6} />
                  <text x={h.cx} y={h.cy - 4} textAnchor="middle" dominantBaseline="central">
                    {h.num}
                  </text>
                  <g className="pips">
                    {PIP_LAYOUT[pips(h.num!)].map(([dx, dy], i) => (
                      <circle key={i} cx={h.cx + dx} cy={h.cy + 8 + dy} r={1.5} />
                    ))}
                  </g>
                </g>
              )}
            </g>
          );
        })}
      </g>

      <g className="ports">
        {game.ports.map((p) => {
          const e = board.edgeById[p.edgeId];
          if (!e) return null;
          const a = board.vertexById[e.a];
          const b = board.vertexById[e.b];
          const h = board.hexById[e.hexes[0]];
          if (!a || !b || !h) return null;
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          const dx = mx - h.cx;
          const dy = my - h.cy;
          const len = Math.hypot(dx, dy) || 1;
          const x = mx + (dx / len) * 34;
          const y = my + (dy / len) * 34;
          const label = p.ratio === 2 ? '2:1 ' + RES_EMOJI[p.res] : '3:1';
          const canEdit = editing && !!onPort;
          return (
            <g
              key={p.edgeId}
              className={'port' + (canEdit ? ' editable' : '')}
              role={canEdit ? 'button' : undefined}
              tabIndex={canEdit ? 0 : undefined}
              aria-label={canEdit ? label + ' limanı — kaldır' : undefined}
              onClick={canEdit ? () => onPort(p.edgeId, true) : undefined}
              onKeyDown={
                canEdit
                  ? (ev) => {
                      if (ev.key !== 'Enter' && ev.key !== ' ') return;
                      ev.preventDefault();
                      onPort(p.edgeId, true);
                    }
                  : undefined
              }
            >
              <title>{label + (canEdit ? ' — kaldırmak için tıkla' : '')}</title>
              <line className="port-stem" x1={mx} y1={my} x2={x} y2={y} />
              <circle className="port-dot" cx={mx} cy={my} r={2.5} />
              <rect x={x - 25} y={y - 11} width={50} height={22} rx={5} />
              <text x={x} y={y} textAnchor="middle" dominantBaseline="central">
                {label}
              </text>
            </g>
          );
        })}
      </g>

      <g className="roads">
        {board.edges.map((e) => {
          const a = board.vertexById[e.a];
          const b = board.vertexById[e.b];
          const owner = game.edges[e.id];
          return (
            <g key={e.id}>
              <line
                className="road-hit"
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                onClick={() => (editing && onPort ? onPort(e.id, false) : onEdge(e.id))}
              />
              {owner && <line className="road" x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colorOf(owner)} />}
            </g>
          );
        })}
      </g>

      <g className="buildings">
        {board.vertices.map((v) => {
          const building = game.vertices[v.id];
          return (
            <g key={v.id}>
              <circle className="vertex-hit" cx={v.x} cy={v.y} r={15} onClick={() => onVertex(v.id)} />
              {building && (
                <polygon
                  className="building"
                  points={building.city ? cityPoints(v.x, v.y) : housePoints(v.x, v.y)}
                  fill={colorOf(building.owner)}
                />
              )}
            </g>
          );
        })}
      </g>

      {placement && (
        <g className="placement" aria-hidden="true">
          {placement.edges.map((eid) => {
            const e = board.edgeById[eid];
            if (!e) return null;
            const a = board.vertexById[e.a];
            const b = board.vertexById[e.b];
            if (!a || !b) return null;
            return <line key={'pe-' + eid} className="place-edge" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
          })}
          {placement.vertices.map((vid) => {
            const v = board.vertexById[vid];
            if (!v) return null;
            return <circle key={'pv-' + vid} className="place-vertex" cx={v.x} cy={v.y} r={12} />;
          })}
        </g>
      )}

      {robber && (
        <g className="robber">
          <circle
            cx={robber.cx}
            cy={robber.cy}
            r={15}
            fill="#0f172a"
            stroke="#e2e8f0"
            strokeOpacity={0.35}
            strokeWidth={1.5}
          />
          <circle cx={robber.cx} cy={robber.cy - 5} r={4.5} fill="#f8fafc" />
          <path
            d={`M ${robber.cx - 5} ${robber.cy + 8} L ${robber.cx - 3} ${robber.cy - 1} L ${robber.cx + 3} ${robber.cy - 1} L ${robber.cx + 5} ${robber.cy + 8} Z`}
            fill="#f8fafc"
          />
        </g>
      )}
    </svg>
    <div className="board-controls">
      <button className="btn" aria-label="Yakınlaştır" onClick={() => zoomCenter(1.25)}>+</button>
      <button className="btn" aria-label="Uzaklaştır" onClick={() => zoomCenter(1 / 1.25)}>−</button>
      <button className="btn" aria-label="Tahtayı sığdır" onClick={() => setView(fit)}>⟲</button>
    </div>
    </>
  );
}
