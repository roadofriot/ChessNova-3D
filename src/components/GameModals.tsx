import { useState } from 'react';
import type { Color, PieceSymbol } from 'chess.js';
import {
  X,
  Trophy,
  RotateCcw,
  BarChart3,
  Play,
  User,
  Users,
  Bot,
  Globe,
  Hand,
  Timer,
  Clock,
  ChevronDown,
} from 'lucide-react';
import {
  CORE_DIFFICULTY_IDS,
  DIFFICULTY_PROFILES,
  TIME_CONTROLS,
  normalizeDifficultyId,
  type DifficultyId,
  type GameConfig,
  type GameMode,
  type GameOverState,
} from '../types/chess';
import { ChessPieceSVG } from './ChessPieceSVG';
import { AdCampaignBanner } from './AdCampaignBanner';
import type { EntitlementState } from '../platform/entitlements';

interface SetupModalProps {
  initialConfig: GameConfig;
  onStart: (config: GameConfig) => void;
  onOpenOnline?: () => void;
  onClose: () => void;
}

export function NewGameModal({ initialConfig, onStart, onOpenOnline, onClose }: SetupModalProps) {
  const [mode, setMode] = useState<GameMode>(
    initialConfig.mode === 'online' ? 'ai' : initialConfig.mode
  );
  const [difficulty, setDifficulty] = useState<DifficultyId>(() =>
    normalizeDifficultyId(initialConfig.difficulty)
  );
  const [botWhiteDifficulty, setBotWhiteDifficulty] = useState<DifficultyId>(() =>
    normalizeDifficultyId(initialConfig.botWhiteDifficulty ?? 'intermediate')
  );
  const [botBlackDifficulty, setBotBlackDifficulty] = useState<DifficultyId>(() =>
    normalizeDifficultyId(initialConfig.botBlackDifficulty ?? 'advanced')
  );
  const [sideChoice, setSideChoice] = useState<'w' | 'b' | 'random'>(initialConfig.playerColor);
  const [timeControlId, setTimeControlId] = useState<string>(initialConfig.timeControlId || '5+0');
  const [touchClockMode, setTouchClockMode] = useState<boolean>(
    initialConfig.touchClockMode ?? true
  );
  const [autoPunchBotClock, setAutoPunchBotClock] = useState<boolean>(
    initialConfig.autoPunchBotClock ?? true
  );

  const isTimed = timeControlId !== 'untimed';

  const handleLaunch = () => {
    if (mode === 'online') {
      onClose();
      onOpenOnline?.();
      return;
    }
    const resolvedColor: Color =
      sideChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : sideChoice;
    onStart({
      mode,
      difficulty,
      playerColor: resolvedColor,
      timeControlId,
      botWhiteDifficulty,
      botBlackDifficulty,
      touchClockMode: isTimed && (mode === 'ai' || mode === 'local' || mode === 'bot') ? touchClockMode : false,
      autoPunchBotClock,
      botClockPolicyV2: true,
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
              Single player, multiplayer, bot duels, touch chess clocks, or training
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
          {/* Primary Player Mode selector: Single, Multiple, Online, Bot */}
          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-[#B8B4A9]">Players &amp; Mode</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'ai', label: 'Single Player', sub: 'Human vs AI', icon: User },
                  { id: 'local', label: 'Multiplayer', sub: '2P Local', icon: Users },
                  { id: 'online', label: 'Online Ranked', sub: 'Live 2P', icon: Globe },
                  { id: 'bot', label: 'Bot Player', sub: 'Bot vs Bot', icon: Bot },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setMode(opt.id);
                      if (opt.id === 'local' && timeControlId === 'untimed') {
                        setTimeControlId('5+0');
                      } else if ((opt.id === 'bot' || opt.id === 'ai') && (timeControlId === '10+0' || timeControlId === 'untimed')) {
                        setTimeControlId('5+0');
                      }
                      if (opt.id === 'bot') {
                        setAutoPunchBotClock(false);
                      }
                    }}
                    className={`px-3 py-2.5 rounded-lg text-left border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#D4A359] text-[#111216] border-[#D4A359]'
                        : 'bg-[#181B24] text-[#D6D2C9] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-xs font-semibold truncate">{opt.label}</span>
                    </div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        active ? 'text-[#111216]/75 font-medium' : 'text-[#9C9990]'
                      }`}
                    >
                      {opt.sub}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Secondary Study / Practice Modes */}
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'opening', label: 'Openings' },
                  { id: 'puzzle', label: 'Puzzles' },
                  { id: 'analysis', label: 'Analysis' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    mode === opt.id
                      ? 'bg-[#D4A359]/22 text-[#F4F1EA] border-[#D4A359]'
                      : 'bg-[#151822] text-[#B8B4A9] border-white/8 hover:border-white/20 hover:text-[#F4F1EA]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {mode === 'online' && (
            <div className="p-3.5 rounded-lg bg-[#161923] border border-[#D4A359]/30 text-xs text-[#C8C4BA] leading-relaxed">
              Launch the Online Ranked Multiplayer Hub to create a public or private room, join a
              friend via room code, climb the global Elo leaderboard, and chat live during matches.
            </div>
          )}

          {/* Engine Difficulty Dropdown (for Single Player / Play vs Bot) */}
          {mode === 'ai' && (
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="bot-difficulty-select"
                  className="text-xs font-medium text-[#B8B4A9]"
                >
                  Bot Difficulty Level
                </label>
                <span className="text-xs font-mono-tabular text-[#D4A359]">
                  Est. {DIFFICULTY_PROFILES[normalizeDifficultyId(difficulty)].elo} ELO ·{' '}
                  {DIFFICULTY_PROFILES[normalizeDifficultyId(difficulty)].maxTimeMs}ms reply
                </span>
              </div>
              <div className="relative">
                <select
                  id="bot-difficulty-select"
                  value={normalizeDifficultyId(difficulty)}
                  onChange={(e) => setDifficulty(normalizeDifficultyId(e.target.value))}
                  className="w-full appearance-none rounded-lg bg-[#181B24] border border-[#D4A359]/45 px-3.5 py-2.5 pr-9 text-xs font-semibold text-[#F4F1EA] focus:outline-none focus:border-[#D4A359] cursor-pointer"
                >
                  {CORE_DIFFICULTY_IDS.map((id) => {
                    const prof = DIFFICULTY_PROFILES[id];
                    return (
                      <option key={id} value={id} className="bg-[#12141B] text-[#F4F1EA]">
                        {prof.label} — Est. {prof.elo} ELO (Depth {prof.depth}, ~{prof.maxTimeMs}ms)
                      </option>
                    );
                  })}
                </select>
                <ChevronDown className="w-4 h-4 text-[#D4A359] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {CORE_DIFFICULTY_IDS.map((id) => {
                  const prof = DIFFICULTY_PROFILES[id];
                  const isSelected = normalizeDifficultyId(difficulty) === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDifficulty(id)}
                      className={`px-3 py-2 rounded-lg text-left border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#D4A359]/18 border-[#D4A359] text-[#F4F1EA]'
                          : 'bg-[#181B24] border-white/10 text-[#C8C4BA] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold">{prof.label}</span>
                        <span className="text-[10px] font-mono-tabular text-[#9C9990]">{prof.elo}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[#9C9990]">
                {DIFFICULTY_PROFILES[normalizeDifficultyId(difficulty)].description}
              </p>
            </div>
          )}

          {/* Dual Bot Strengths (for Bot vs Bot Match) */}
          {mode === 'bot' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-[#161923] border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="bot-white-difficulty-select" className="font-semibold text-[#F4F1EA]">
                    White Bot
                  </label>
                  <span className="font-mono-tabular text-[#D4A359]">
                    {DIFFICULTY_PROFILES[normalizeDifficultyId(botWhiteDifficulty)].elo}
                  </span>
                </div>
                <div className="relative">
                  <select
                    id="bot-white-difficulty-select"
                    value={normalizeDifficultyId(botWhiteDifficulty)}
                    onChange={(e) => setBotWhiteDifficulty(normalizeDifficultyId(e.target.value))}
                    className="w-full appearance-none rounded-md bg-[#11141D] border border-white/15 px-2.5 py-2 pr-8 text-xs font-medium text-[#F4F1EA] focus:outline-none focus:border-[#D4A359] cursor-pointer"
                  >
                    {CORE_DIFFICULTY_IDS.map((id) => (
                      <option key={`w-${id}`} value={id} className="bg-[#12141B] text-[#F4F1EA]">
                        {DIFFICULTY_PROFILES[id].label} ({DIFFICULTY_PROFILES[id].elo})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#D4A359] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#161923] border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="bot-black-difficulty-select" className="font-semibold text-[#F4F1EA]">
                    Black Bot
                  </label>
                  <span className="font-mono-tabular text-[#D4A359]">
                    {DIFFICULTY_PROFILES[normalizeDifficultyId(botBlackDifficulty)].elo}
                  </span>
                </div>
                <div className="relative">
                  <select
                    id="bot-black-difficulty-select"
                    value={normalizeDifficultyId(botBlackDifficulty)}
                    onChange={(e) => setBotBlackDifficulty(normalizeDifficultyId(e.target.value))}
                    className="w-full appearance-none rounded-md bg-[#11141D] border border-white/15 px-2.5 py-2 pr-8 text-xs font-medium text-[#F4F1EA] focus:outline-none focus:border-[#D4A359] cursor-pointer"
                  >
                    {CORE_DIFFICULTY_IDS.map((id) => (
                      <option key={`b-${id}`} value={id} className="bg-[#12141B] text-[#F4F1EA]">
                        {DIFFICULTY_PROFILES[id].label} ({DIFFICULTY_PROFILES[id].elo})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#D4A359] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </div>
          )}

          {/* Side selection (Single Player) */}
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
          {(mode === 'ai' || mode === 'local' || mode === 'bot') && (
            <div className="space-y-3">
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

              {/* Touch Chess Clock Option (for timed Human, Bot & Multi-Bot play) */}
              {isTimed && (mode === 'ai' || mode === 'local' || mode === 'bot') && (
                <div className="p-3 rounded-lg bg-[#161923] border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#E6E2D8]">
                      Chess Clock Mode
                    </span>
                    <span className="text-[10px] text-[#D4A359]">
                      {touchClockMode ? 'Tap Clock After Move' : 'Automatic Switch'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTouchClockMode(false)}
                      className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                        !touchClockMode
                          ? 'bg-[#D4A359]/18 border-[#D4A359] text-[#F4F1EA]'
                          : 'bg-[#11141D] border-white/10 text-[#B8B4A9] hover:border-white/20'
                      }`}
                    >
                      <Timer className="w-3.5 h-3.5" />
                      <span>Auto Clock</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTouchClockMode(true)}
                      className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                        touchClockMode
                          ? 'bg-[#D4A359]/18 border-[#D4A359] text-[#F4F1EA]'
                          : 'bg-[#11141D] border-white/10 text-[#B8B4A9] hover:border-white/20'
                      }`}
                    >
                      <Hand className="w-3.5 h-3.5" />
                      <span>Touch Clock (Tap)</span>
                    </button>
                  </div>

                  {touchClockMode && (mode === 'ai' || mode === 'bot') && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/8">
                      <span className="text-[11px] text-[#B8B4A9]">
                        {mode === 'bot' ? 'Multi-Bot Clock Handoff' : 'Bot Clock Handoff'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setAutoPunchBotClock(false)}
                          className={`px-2 py-1 rounded text-[10px] font-medium border cursor-pointer ${
                            !autoPunchBotClock
                              ? 'bg-[#D4A359]/20 border-[#D4A359] text-[#F4F1EA]'
                              : 'bg-[#11141D] border-white/10 text-[#9C9990]'
                          }`}
                        >
                          Manual Tap
                        </button>
                        <button
                          type="button"
                          onClick={() => setAutoPunchBotClock(true)}
                          className={`px-2 py-1 rounded text-[10px] font-medium border cursor-pointer ${
                            autoPunchBotClock
                              ? 'bg-[#D4A359]/20 border-[#D4A359] text-[#F4F1EA]'
                              : 'bg-[#11141D] border-white/10 text-[#9C9990]'
                          }`}
                        >
                          Auto-Tap Bot
                        </button>
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-[#9C9990]">
                    {touchClockMode
                      ? mode === 'ai'
                        ? autoPunchBotClock
                          ? 'Tap your clock button after moving; the bot responds fast and taps back instantaneously with zero delay.'
                          : 'Tap your clock button after moving so the bot replies fast, then tap the Bot button to start your turn.'
                        : mode === 'bot'
                          ? autoPunchBotClock
                            ? 'Bots play fast continuously and auto-tap their clocks instantaneously.'
                            : 'Tap each Bot clock button after its fast move to advance the duel turn-by-turn.'
                          : 'After moving a piece, tap your clock button (or press Space) to pass the turn to the other player.'
                      : 'Clocks switch automatically as soon as each move is placed on the board.'}
                  </p>
                </div>
              )}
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
            {mode === 'online' ? 'Open Online Hub' : mode === 'bot' ? 'Start Bot Match' : 'Start Match'}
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
  entitlement?: EntitlementState;
  onOpenPlans?: () => void;
  onAnalyze: () => void;
  onRematch: () => void;
  onNewSetup: () => void;
  onClose: () => void;
}

export function GameOverModal({
  gameOver,
  openingName,
  moveCount,
  entitlement,
  onOpenPlans,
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

        {gameOver.timeoutSummary && (() => {
          const ts = gameOver.timeoutSummary;
          const fmtSec = (sec: number) => {
            const s = Math.max(0, Math.floor(sec));
            const m = Math.floor(s / 60);
            const r = s % 60;
            return `${m}:${String(r).padStart(2, '0')}`;
          };
          const fmtMs = (ms: number) => {
            const totalSec = Math.max(0, Math.round(ms / 1000));
            const m = Math.floor(totalSec / 60);
            const s = totalSec % 60;
            return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${(ms / 1000).toFixed(1)}s`;
          };
          const timedOutLabel = ts.timedOutColor === 'w' ? 'White' : 'Black';
          const oppLabel = ts.timedOutColor === 'w' ? 'Black' : 'White';
          return (
            <div className="mt-4 p-3.5 rounded-lg bg-red-500/10 border border-red-400/35 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-red-200">
                  <Clock className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  <span>
                    {timedOutLabel} Timed Out
                    {ts.awaitingTapOut ? ' (Tap-Out Expired)' : ''}
                  </span>
                </div>
                <span className="text-[11px] font-mono-tabular text-[#F4F1EA]">
                  Elapsed {fmtMs(ts.totalMatchMs)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded bg-[#101219] border border-white/8">
                  <div className="text-[10px] text-[#9C9990]">White Used</div>
                  <div className="text-xs font-mono-tabular font-semibold text-[#F4F1EA]">
                    {fmtMs(ts.whiteTotalMs)}
                  </div>
                  <div className="text-[9px] font-mono-tabular text-[#7D7A72]">
                    avg {ts.whiteAvgMs > 0 ? fmtMs(ts.whiteAvgMs) : '—'}
                  </div>
                </div>
                <div className="p-2 rounded bg-[#101219] border border-white/8">
                  <div className="text-[10px] text-[#9C9990]">Black Used</div>
                  <div className="text-xs font-mono-tabular font-semibold text-[#D4A359]">
                    {fmtMs(ts.blackTotalMs)}
                  </div>
                  <div className="text-[9px] font-mono-tabular text-[#7D7A72]">
                    avg {ts.blackAvgMs > 0 ? fmtMs(ts.blackAvgMs) : '—'}
                  </div>
                </div>
                <div className="p-2 rounded bg-[#101219] border border-white/8">
                  <div className="text-[10px] text-[#9C9990]">{oppLabel} Left</div>
                  <div className="text-xs font-mono-tabular font-semibold text-emerald-300">
                    {fmtSec(ts.opponentRemainingSec)}
                  </div>
                  <div className="text-[9px] font-mono-tabular text-[#7D7A72]">
                    {ts.movesPlayed} plies
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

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

          {entitlement && onOpenPlans && (
            <AdCampaignBanner
              placement="post_game_card"
              entitlement={entitlement}
              onUpgradeClick={onOpenPlans}
              className="mt-1"
            />
          )}
        </div>
      </div>
    </div>
  );
}
