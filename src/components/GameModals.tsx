import { useState } from 'react';
import type { Color, PieceSymbol } from 'chess.js';
import { X, Trophy, RotateCcw, BarChart3, Play } from 'lucide-react';
import {
  DIFFICULTY_PROFILES,
  TIME_CONTROLS,
  type DifficultyId,
  type GameConfig,
  type GameMode,
  type GameOverState,
} from '../types/chess';
import { ChessPieceSVG } from './ChessPieceSVG';

interface SetupModalProps {
  initialConfig: GameConfig;
  onStart: (config: GameConfig) => void;
  onClose: () => void;
}

export function NewGameModal({ initialConfig, onStart, onClose }: SetupModalProps) {
  const [mode, setMode] = useState<GameMode>(
    initialConfig.mode === 'online' ? 'ai' : initialConfig.mode
  );
  const [difficulty, setDifficulty] = useState<DifficultyId>(initialConfig.difficulty);
  const [sideChoice, setSideChoice] = useState<'w' | 'b' | 'random'>(initialConfig.playerColor);
  const [timeControlId, setTimeControlId] = useState<string>(initialConfig.timeControlId);

  const handleLaunch = () => {
    const resolvedColor: Color =
      sideChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : sideChoice;
    onStart({
      mode,
      difficulty,
      playerColor: resolvedColor,
      timeControlId,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="New Game Setup"
    >
      <div className="w-full max-w-xl rounded-xl bg-[#12141B] border border-white/12 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-wider text-[#F4F1EA]">
              Match Setup
            </h2>
            <p className="text-xs text-[#9C9990] mt-0.5">
              Offline engine, local pass-and-play, tactical training, or open analysis
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup"
            className="p-2 rounded-lg text-[#9C9990] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto chess-scroll">
          {/* Mode selector */}
          <div>
            <label className="block text-xs font-medium text-[#B8B4A9] mb-2">Game Mode</label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {(
                [
                  { id: 'ai', label: 'Solo vs AI' },
                  { id: 'local', label: 'Pass & Play' },
                  { id: 'opening', label: 'Openings' },
                  { id: 'puzzle', label: 'Puzzles' },
                  { id: 'analysis', label: 'Analysis' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`px-3 py-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    mode === opt.id
                      ? 'bg-[#D4A359] text-[#111216] border-[#D4A359] font-semibold'
                      : 'bg-[#181B24] text-[#D6D2C9] border-white/10 hover:border-white/25'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Engine Difficulty (for Solo AI) */}
          {mode === 'ai' && (
            <div>
              <div className="flex items-baseline justify-between mb-2">
                <label className="text-xs font-medium text-[#B8B4A9]">Engine Strength</label>
                <span className="text-xs font-mono-tabular text-[#D4A359]">
                  Est. {DIFFICULTY_PROFILES[difficulty].elo} ELO · Depth {DIFFICULTY_PROFILES[difficulty].depth}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(Object.keys(DIFFICULTY_PROFILES) as DifficultyId[]).map((id) => {
                  const prof = DIFFICULTY_PROFILES[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDifficulty(id)}
                      className={`px-3 py-2.5 rounded-lg text-left border transition-colors cursor-pointer ${
                        difficulty === id
                          ? 'bg-[#D4A359]/18 border-[#D4A359] text-[#F4F1EA]'
                          : 'bg-[#181B24] border-white/10 text-[#C8C4BA] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{prof.label}</span>
                        <span className="text-[11px] font-mono-tabular text-[#9C9990]">{prof.elo}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-[#9C9990]">{DIFFICULTY_PROFILES[difficulty].description}</p>
            </div>
          )}

          {/* Side selection */}
          {mode === 'ai' && (
            <div>
              <label className="block text-xs font-medium text-[#B8B4A9] mb-2">Play As</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'w', label: 'White' },
                    { id: 'random', label: 'Random' },
                    { id: 'b', label: 'Black' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSideChoice(s.id)}
                    className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      sideChoice === s.id
                        ? 'bg-[#D4A359]/18 border-[#D4A359] text-[#F4F1EA]'
                        : 'bg-[#181B24] border-white/10 text-[#C8C4BA] hover:border-white/20'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Time Control */}
          {(mode === 'ai' || mode === 'local') && (
            <div>
              <label className="block text-xs font-medium text-[#B8B4A9] mb-2">Time Control</label>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {TIME_CONTROLS.map((tc) => (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => setTimeControlId(tc.id)}
                    className={`px-2.5 py-2 rounded-lg text-center border transition-colors cursor-pointer ${
                      timeControlId === tc.id
                        ? 'bg-[#D4A359]/18 border-[#D4A359] text-[#F4F1EA]'
                        : 'bg-[#181B24] border-white/10 text-[#C8C4BA] hover:border-white/20'
                    }`}
                  >
                    <div className="text-xs font-mono-tabular font-semibold">{tc.label}</div>
                    <div className="text-[10px] text-[#9C9990]">{tc.category}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-white/10 bg-[#0E1016]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-[#C8C4BA] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleLaunch}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D4A359] hover:bg-[#E3B66F] text-[#111216] text-xs font-semibold transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Start Match
          </button>
        </div>
      </div>
    </div>
  );
}

interface PromotionModalProps {
  color: Color;
  onSelect: (piece: PieceSymbol) => void;
  onCancel: () => void;
}

export function PromotionModal({ color, onSelect, onCancel }: PromotionModalProps) {
  const choices: Array<{ type: PieceSymbol; label: string }> = [
    { type: 'q', label: 'Queen' },
    { type: 'r', label: 'Rook' },
    { type: 'b', label: 'Bishop' },
    { type: 'n', label: 'Knight' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="Pawn Promotion"
    >
      <div className="w-full max-w-sm rounded-xl bg-[#12141B] border border-[#D4A359]/40 p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-base font-semibold text-[#F4F1EA] tracking-wide">
            Promote Pawn
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel promotion"
            className="p-1.5 rounded-md text-[#9C9990] hover:text-[#F4F1EA] hover:bg-white/8 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-4 gap-2.5">
          {choices.map((c) => (
            <button
              key={c.type}
              type="button"
              onClick={() => onSelect(c.type)}
              className="flex flex-col items-center gap-1.5 p-3 rounded-lg bg-[#1A1D27] hover:bg-[#D4A359]/20 border border-white/10 hover:border-[#D4A359] transition-colors cursor-pointer"
            >
              <div className="w-11 h-11">
                <ChessPieceSVG type={c.type} color={color} />
              </div>
              <span className="text-[11px] font-medium text-[#E8E4DA]">{c.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  gameOver: GameOverState;
  openingName: string | null;
  moveCount: number;
  onAnalyze: () => void;
  onRematch: () => void;
  onNewSetup: () => void;
  onClose: () => void;
}

export function GameOverModal({
  gameOver,
  openingName,
  moveCount,
  onAnalyze,
  onRematch,
  onNewSetup,
  onClose,
}: GameOverModalProps) {
  const headline =
    gameOver.winner === 'draw'
      ? 'Match Drawn'
      : gameOver.winner === 'w'
        ? 'White Victorious'
        : 'Black Victorious';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="Game Over"
    >
      <div className="w-full max-w-md rounded-xl bg-[#12141B] border border-[#D4A359]/45 p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#D4A359]/18 border border-[#D4A359]/40 flex items-center justify-center">
              <Trophy className="w-5 h-5 text-[#D4A359]" />
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F4F1EA] tracking-wide">
                {headline}
              </h2>
              <p className="text-xs text-[#B8B4A9] mt-0.5">
                {gameOver.reason} · <span className="font-mono-tabular text-[#D4A359]">{gameOver.resultCode}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-md text-[#9C9990] hover:text-[#F4F1EA] hover:bg-white/8 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 py-3.5 border-y border-white/10 flex items-center justify-between text-xs text-[#B8B4A9]">
          <span>{openingName ?? 'Custom Position'}</span>
          <span className="font-mono-tabular">{Math.ceil(moveCount / 2)} moves</span>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onAnalyze}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] text-xs font-semibold transition-colors cursor-pointer"
          >
            <BarChart3 className="w-4 h-4" />
            Analyze Game Move-by-Move
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRematch}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1D27] hover:bg-[#232735] border border-white/10 text-[#F4F1EA] text-xs font-medium transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Rematch
            </button>
            <button
              type="button"
              onClick={onNewSetup}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1D27] hover:bg-[#232735] border border-white/10 text-[#F4F1EA] text-xs font-medium transition-colors cursor-pointer"
            >
              New Setup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
