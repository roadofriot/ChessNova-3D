import { useRef } from 'react';
import { Chess, type Square } from 'chess.js';
import type {
  BoardThemeId,
  GhostPieceHint,
  ThreatOverlay,
  VisualArrow,
} from '../types/chess';
import { ChessPieceSVG } from './ChessPieceSVG';

interface Board2DProps {
  fen: string;
  flipped: boolean;
  theme: BoardThemeId;
  selectedSquare: Square | null;
  legalTargets: Square[];
  captureTargets: Square[];
  lastMove: { from: Square; to: Square } | null;
  checkSquare: Square | null;
  hintOriginSquare: Square | null;
  hintTargetSquare: Square | null;
  arrows: VisualArrow[];
  ghostPiece: GhostPieceHint | null;
  threatOverlay: ThreatOverlay | null;
  showThreatMap: boolean;
  showCoordinates?: boolean;
  boardScale?: number;
  reviewMode?: boolean;
  reviewMoveTone?: 'default' | 'brilliant' | 'best' | 'mistake' | 'blunder';
  onSquareClick: (sq: Square) => void;
  onBackgroundDoubleTap?: () => void;
}

const REVIEW_TONE_STYLES: Record<
  'default' | 'brilliant' | 'best' | 'mistake' | 'blunder',
  { fromBg: string; toBg: string; ringSoft: string; ringBright: string; dotColor: string }
> = {
  default: {
    fromBg: 'rgba(229, 184, 105, 0.3)',
    toBg: 'rgba(245, 200, 107, 0.44)',
    ringSoft: 'rgba(245, 200, 107, 0.48)',
    ringBright: 'rgba(253, 230, 138, 0.92)',
    dotColor: 'rgba(253, 230, 138, 0.72)',
  },
  brilliant: {
    fromBg: 'rgba(56, 189, 248, 0.28)',
    toBg: 'rgba(34, 211, 238, 0.42)',
    ringSoft: 'rgba(56, 189, 248, 0.52)',
    ringBright: 'rgba(165, 243, 252, 0.94)',
    dotColor: 'rgba(165, 243, 252, 0.78)',
  },
  best: {
    fromBg: 'rgba(52, 211, 153, 0.26)',
    toBg: 'rgba(16, 185, 129, 0.4)',
    ringSoft: 'rgba(52, 211, 153, 0.48)',
    ringBright: 'rgba(167, 243, 208, 0.92)',
    dotColor: 'rgba(167, 243, 208, 0.76)',
  },
  mistake: {
    fromBg: 'rgba(251, 146, 60, 0.28)',
    toBg: 'rgba(249, 115, 22, 0.42)',
    ringSoft: 'rgba(251, 146, 60, 0.5)',
    ringBright: 'rgba(254, 215, 170, 0.92)',
    dotColor: 'rgba(254, 215, 170, 0.78)',
  },
  blunder: {
    fromBg: 'rgba(248, 113, 113, 0.3)',
    toBg: 'rgba(239, 68, 68, 0.44)',
    ringSoft: 'rgba(248, 113, 113, 0.52)',
    ringBright: 'rgba(254, 202, 202, 0.94)',
    dotColor: 'rgba(254, 202, 202, 0.8)',
  },
};

const THEME_COLORS: Record<BoardThemeId, { light: string; dark: string; frame: string; coord: string }> = {
  walnut: { light: '#E0CCA9', dark: '#855736', frame: '#24160F', coord: '#D8B377' },
  marble: { light: '#DFDCD2', dark: '#57636F', frame: '#191D22', coord: '#DFC389' },
  obsidian: { light: '#C1C7D2', dark: '#454E5C', frame: '#14171D', coord: '#DDA95C' },
  crystal: { light: '#D1E2F0', dark: '#4D738F', frame: '#141D26', coord: '#9BD2EC' },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToPercentCenter(sq: Square, flipped: boolean): { x: number; y: number } {
  const f = sq.charCodeAt(0) - 97;
  const r = 8 - parseInt(sq[1], 10);
  const col = flipped ? 7 - f : f;
  const row = flipped ? 7 - r : r;
  return { x: col * 12.5 + 6.25, y: row * 12.5 + 6.25 };
}

export function Board2D({
  fen,
  flipped,
  theme,
  selectedSquare,
  legalTargets,
  captureTargets,
  lastMove,
  checkSquare,
  hintOriginSquare,
  hintTargetSquare,
  arrows,
  ghostPiece,
  threatOverlay,
  showThreatMap,
  showCoordinates = true,
  boardScale = 1,
  reviewMode = false,
  reviewMoveTone = 'default',
  onSquareClick,
  onBackgroundDoubleTap,
}: Board2DProps) {
  const lastBgTapRef = useRef<{ ts: number; x: number; y: number }>({ ts: 0, x: 0, y: 0 });
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    chess = new Chess();
  }
  const colors = THEME_COLORS[theme] ?? THEME_COLORS.walnut;

  const rows = flipped ? [...RANKS].reverse() : RANKS;
  const cols = flipped ? [...FILES].reverse() : FILES;

  const legalSet = new Set(legalTargets);
  const captureSet = new Set(captureTargets);
  const attackedSet = new Set(showThreatMap ? (threatOverlay?.attackedByOpponent ?? []) : []);
  const hangingSet = new Set(showThreatMap ? (threatOverlay?.hangingSquares ?? []) : []);

  return (
    <div
      onPointerUp={(e) => {
        if (e.target !== e.currentTarget || !onBackgroundDoubleTap) return;
        const now = performance.now();
        const prev = lastBgTapRef.current;
        if (now - prev.ts < 340 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 42) {
          lastBgTapRef.current.ts = 0;
          onBackgroundDoubleTap();
        } else {
          lastBgTapRef.current = { ts: now, x: e.clientX, y: e.clientY };
        }
      }}
      className="w-full h-full flex items-center justify-center p-2.5 sm:p-5 select-none"
    >
      <div
        className="relative aspect-square rounded-xl p-2 sm:p-3.5 shadow-2xl border border-white/10 transition-all duration-200"
        style={{
          backgroundColor: colors.frame,
          width: `min(${Math.round(76 * Math.max(0.6, Math.min(1, boardScale)))}vh, ${Math.round(92 * Math.max(0.6, Math.min(1, boardScale)))}vw, ${Math.round(740 * Math.max(0.6, Math.min(1, boardScale)))}px)`,
        }}
      >
        <div className="relative w-full h-full grid grid-cols-8 grid-rows-8 rounded-md overflow-hidden ring-1 ring-[#D4A359]/40">
          {rows.map((rank, rIdx) =>
            cols.map((file, cIdx) => {
              const sq = `${file}${rank}` as Square;
              const isLight = (rIdx + cIdx) % 2 === 0;
              const piece = chess.get(sq);
              const isSelected = selectedSquare === sq;
              const isLastFrom = lastMove?.from === sq;
              const isLastTo = lastMove?.to === sq;
              const isLast = isLastFrom || isLastTo;
              const isCheck = checkSquare === sq;
              const isLegal = legalSet.has(sq);
              const isCapture = captureSet.has(sq);
              const isHintOrigin = hintOriginSquare === sq;
              const isHintTarget = hintTargetSquare === sq;
              const isAttacked = attackedSet.has(sq);
              const isHanging = hangingSet.has(sq);

              return (
                <button
                  key={sq}
                  type="button"
                  onClick={() => onSquareClick(sq)}
                  aria-label={`Square ${sq}${piece ? ` ${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}` : ''}`}
                  className="relative w-full h-full flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#D4A359] cursor-pointer shadow-[inset_0_0_0_0.75px_rgba(18,14,10,0.22)]"
                  style={{ backgroundColor: isLight ? colors.light : colors.dark }}
                >
                  {/* Last move highlight (subtle staggered origin-to-destination pulse during post-game review) */}
                  {isLast &&
                    (reviewMode && lastMove ? (
                      (() => {
                        const toneStyle = REVIEW_TONE_STYLES[reviewMoveTone];
                        return (
                          <>
                            <span
                              key={`rev-${lastMove.from}-${lastMove.to}-${sq}-${reviewMoveTone}`}
                              className={`absolute inset-0 pointer-events-none ${
                                isLastTo ? 'review-move-pulse-to' : 'review-move-pulse-from'
                              }`}
                              style={
                                {
                                  backgroundColor: isLastTo ? toneStyle.toBg : toneStyle.fromBg,
                                  '--review-ring-soft': toneStyle.ringSoft,
                                  '--review-ring-bright': toneStyle.ringBright,
                                } as React.CSSProperties
                              }
                            />
                            {isLastFrom && !piece && (
                              <span
                                className="w-[18%] h-[18%] rounded-full pointer-events-none z-10 review-move-pulse-from"
                                style={{ backgroundColor: toneStyle.dotColor }}
                              />
                            )}
                          </>
                        );
                      })()
                    ) : (
                      <span className="absolute inset-0 bg-[#D4A359]/35 pointer-events-none" />
                    ))}

                  {/* Threat map overlays */}
                  {isAttacked && (
                    <span className="absolute inset-0 bg-red-600/25 pointer-events-none" />
                  )}
                  {isHanging && (
                    <span className="absolute inset-0 bg-red-600/40 ring-2 ring-inset ring-red-400 pointer-events-none" />
                  )}

                  {/* Hint square rings */}
                  {isHintOrigin && (
                    <span className="absolute inset-0 bg-amber-400/35 ring-2 ring-inset ring-amber-300 pointer-events-none" />
                  )}
                  {isHintTarget && (
                    <span className="absolute inset-0 bg-emerald-500/35 ring-2 ring-inset ring-emerald-300 pointer-events-none" />
                  )}

                  {/* Selected square */}
                  {isSelected && (
                    <span className="absolute inset-0 bg-[#D4A359]/45 ring-2 ring-inset ring-[#F3D28B] pointer-events-none" />
                  )}

                  {/* Check king ring */}
                  {isCheck && (
                    <span
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(239,68,68,0.8) 0%, rgba(239,68,68,0.2) 65%, transparent 100%)',
                      }}
                    />
                  )}

                  {/* Rank & File coordinates */}
                  {showCoordinates && cIdx === 0 && (
                    <span
                      className="absolute top-0.5 left-1 text-[10px] font-mono-tabular font-semibold leading-none opacity-80 pointer-events-none"
                      style={{ color: isLight ? colors.dark : colors.light }}
                    >
                      {rank}
                    </span>
                  )}
                  {showCoordinates && rIdx === 7 && (
                    <span
                      className="absolute bottom-0.5 right-1 text-[10px] font-mono-tabular font-semibold leading-none opacity-80 pointer-events-none"
                      style={{ color: isLight ? colors.dark : colors.light }}
                    >
                      {file}
                    </span>
                  )}

                  {/* Legal quiet move dot */}
                  {isLegal && (
                    <span className="w-[26%] h-[26%] rounded-full bg-emerald-400/80 ring-2 ring-emerald-200/40 pointer-events-none z-10" />
                  )}

                  {/* Legal capture ring */}
                  {isCapture && (
                    <span className="absolute inset-[7%] rounded-full border-[4px] border-red-400/85 pointer-events-none z-10" />
                  )}

                  {/* Ghost piece preview */}
                  {ghostPiece && ghostPiece.square === sq && !piece && (
                    <div className="w-[82%] h-[82%] opacity-45 pointer-events-none z-10">
                      <ChessPieceSVG type={ghostPiece.type} color={ghostPiece.color} />
                    </div>
                  )}

                  {/* Live chess piece */}
                  {piece && (
                    <div
                      className={`w-[86%] h-[86%] relative z-10 transition-transform duration-150 ${
                        isSelected ? '-translate-y-1 scale-105' : ''
                      }`}
                    >
                      <ChessPieceSVG type={piece.type} color={piece.color} />
                    </div>
                  )}
                </button>
              );
            })
          )}

          {/* SVG Arrow Overlay Layer */}
          {arrows.length > 0 && (
            <svg
              viewBox="0 0 100 100"
              className="absolute inset-0 w-full h-full pointer-events-none z-20"
            >
              <defs>
                <marker id="arr-best" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                  <path d="M0,0 L4,2 L0,4 Z" fill="#10B981" />
                </marker>
                <marker id="arr-candidate" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                  <path d="M0,0 L4,2 L0,4 Z" fill="#38BDF8" />
                </marker>
                <marker id="arr-defense" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                  <path d="M0,0 L4,2 L0,4 Z" fill="#60A5FA" />
                </marker>
                <marker id="arr-threat" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                  <path d="M0,0 L4,2 L0,4 Z" fill="#EF4444" />
                </marker>
              </defs>
              {arrows.map((a, idx) => {
                const start = squareToPercentCenter(a.from, flipped);
                const end = squareToPercentCenter(a.to, flipped);
                const dx = end.x - start.x;
                const dy = end.y - start.y;
                const len = Math.hypot(dx, dy) || 1;
                const ex = end.x - (dx / len) * 2.4;
                const ey = end.y - (dy / len) * 2.4;
                const color =
                  a.kind === 'best'
                    ? '#10B981'
                    : a.kind === 'threat'
                      ? '#EF4444'
                      : a.kind === 'defense'
                        ? '#60A5FA'
                        : '#38BDF8';
                return (
                  <line
                    key={`${a.from}-${a.to}-${a.kind}-${idx}`}
                    x1={start.x}
                    y1={start.y}
                    x2={ex}
                    y2={ey}
                    stroke={color}
                    strokeWidth={a.kind === 'best' ? 1.9 : 1.35}
                    strokeOpacity={a.kind === 'best' ? 0.88 : 0.72}
                    strokeLinecap="round"
                    markerEnd={`url(#arr-${a.kind})`}
                  />
                );
              })}
            </svg>
          )}
        </div>
      </div>
    </div>
  );
}
