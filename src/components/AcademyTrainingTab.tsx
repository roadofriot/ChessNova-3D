import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  GraduationCap,
  Lightbulb,
  LogIn,
  Play,
  Puzzle,
  RotateCcw,
  Trash2,
  Trophy,
  WifiOff,
} from 'lucide-react';
import type {
  ChessPuzzle,
  DailyPuzzleSolveDoc,
  LocalDailySolveRecord,
  OpeningRepertoireLine,
  SavedGameRecord,
} from '../types/chess';
import { formatSolveDuration, getPuzzleDifficulty } from '../data/puzzles';

export type AcademySubTab = 'daily' | 'openings' | 'puzzles';

interface AcademyTrainingTabProps {
  activeSubTab: AcademySubTab;
  onSubTabChange: (tab: AcademySubTab) => void;
  // Daily Puzzle & Persistent Fastest-Solve Leaderboard
  dailyDateKey: string;
  dailyPuzzle: ChessPuzzle;
  isDailyPuzzleActive: boolean;
  dailyElapsedMs: number;
  dailyLeaderboard: DailyPuzzleSolveDoc[];
  myDailySolve: DailyPuzzleSolveDoc | null;
  localDailySolve: LocalDailySolveRecord | null;
  submittingDailySolve: boolean;
  authUser: User | null;
  isOnlineNetwork: boolean;
  onSignInGoogle: () => Promise<void>;
  onStartDailyPuzzle: () => void;
  onSubmitLocalDailyToCloud: () => Promise<void>;
  // Opening Repertoire Practice
  repertoireLines: OpeningRepertoireLine[];
  activeOpening: OpeningRepertoireLine | null;
  openingStepIdx: number;
  openingStatus: 'ready' | 'correct' | 'wrong' | 'completed';
  openingFeedback: string;
  openingMistakes: number;
  masteredOpeningIds: string[];
  onStartOpeningPractice: (line: OpeningRepertoireLine) => void;
  onRestartOpeningPractice: () => void;
  onRequestHint: () => void;
  // Curated Tactical Puzzles & Local Saved History
  puzzles: ChessPuzzle[];
  activePuzzleId: string | null;
  solvedPuzzleIds: string[];
  puzzleRating: number;
  puzzleStreak: number;
  onStartPuzzle: (puzzle: ChessPuzzle) => void;
  savedGames: SavedGameRecord[];
  onLoadSavedGame: (record: SavedGameRecord) => void;
  onDeleteSavedGame: (id: string) => void;
}

export function AcademyTrainingTab({
  activeSubTab,
  onSubTabChange,
  dailyDateKey,
  dailyPuzzle,
  isDailyPuzzleActive,
  dailyElapsedMs,
  dailyLeaderboard,
  myDailySolve,
  localDailySolve,
  submittingDailySolve,
  authUser,
  isOnlineNetwork,
  onSignInGoogle,
  onStartDailyPuzzle,
  onSubmitLocalDailyToCloud,
  repertoireLines,
  activeOpening,
  openingStepIdx,
  openingStatus,
  openingFeedback,
  openingMistakes,
  masteredOpeningIds,
  onStartOpeningPractice,
  onRestartOpeningPractice,
  onRequestHint,
  puzzles,
  activePuzzleId,
  solvedPuzzleIds,
  puzzleRating,
  puzzleStreak,
  onStartPuzzle,
  savedGames,
  onLoadSavedGame,
  onDeleteSavedGame,
}: AcademyTrainingTabProps) {
  const subTab = activeSubTab;
  const setSubTab = onSubTabChange;
  const [sideFilter, setSideFilter] = useState<'all' | 'w' | 'b'>('all');
  const [puzzleFilter, setPuzzleFilter] = useState<string>('All');
  const [signingIn, setSigningIn] = useState(false);

  const solvedToday = Boolean(myDailySolve || localDailySolve);
  const mySolveTimeMs = myDailySolve?.solveTimeMs ?? localDailySolve?.solveTimeMs ?? null;
  const myMistakes = myDailySolve?.mistakes ?? localDailySolve?.mistakes ?? 0;
  const dailyDifficulty = getPuzzleDifficulty(dailyPuzzle);

  const myDailyRank = useMemo(() => {
    if (!authUser) return null;
    const idx = dailyLeaderboard.findIndex((entry) => entry.uid === authUser.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [dailyLeaderboard, authUser]);

  const filteredRepertoire = useMemo(() => {
    if (sideFilter === 'all') return repertoireLines;
    return repertoireLines.filter((r) => r.side === sideFilter);
  }, [repertoireLines, sideFilter]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(puzzles.map((p) => p.category)))],
    [puzzles]
  );

  const filteredPuzzles = useMemo(
    () => (puzzleFilter === 'All' ? puzzles : puzzles.filter((p) => p.category === puzzleFilter)),
    [puzzles, puzzleFilter]
  );

  const gamesWithReview = savedGames.filter((g) => typeof g.whiteAccuracy === 'number');
  const totalBlunders = savedGames.reduce((acc, g) => acc + (g.blundersCount ?? 0), 0);
  const adaptiveTip =
    totalBlunders >= 3
      ? 'Recent matches show tactical oversights. Focus on Back Rank and Fork puzzles to sharpen blunder checks.'
      : solvedPuzzleIds.length < 4
        ? 'Start with Mate in 1 and Fork drills to build instant pattern recognition.'
        : 'Strong tactical momentum — try Mate in 2 and Opening Repertoire lines to elevate calculation depth.';

  // Compute user-move accuracy for active opening practice
  const activeUserMovesTotal = activeOpening
    ? activeOpening.steps.filter((_, idx) => (idx % 2 === 0 ? 'w' : 'b') === activeOpening.side).length
    : 0;
  const activeUserMovesDone = activeOpening
    ? activeOpening.steps
        .slice(0, openingStepIdx)
        .filter((_, idx) => (idx % 2 === 0 ? 'w' : 'b') === activeOpening.side).length
    : 0;
  const openingAccuracy =
    activeUserMovesDone > 0
      ? Math.max(
          0,
          Math.round((activeUserMovesDone / (activeUserMovesDone + openingMistakes)) * 100)
        )
      : 100;

  return (
    <div className="space-y-4">
      {/* Sub-Navigation Bar: Daily | Openings | Puzzles */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#151822] border border-white/8">
        {(
          [
            { id: 'daily', label: 'Daily', icon: Calendar },
            { id: 'openings', label: 'Openings', icon: GraduationCap },
            { id: 'puzzles', label: 'Puzzles', icon: Puzzle },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#D4A359] text-[#111216] font-semibold'
                  : 'text-[#B8B4A9] hover:text-[#F4F1EA]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: DAILY TACTICAL PUZZLE & PERSISTENT FASTEST-SOLVE LEADERBOARD */}
      {subTab === 'daily' && (
        <div className="space-y-4">
          {/* Today's Daily Puzzle Card */}
          <section className="p-3.5 rounded-lg bg-[#151822] border border-[#D4A359]/35 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#D4A359] uppercase tracking-wider">
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  <span>Daily Challenge · {dailyDateKey} UTC</span>
                </div>
                <div className="flex items-center flex-wrap gap-2 mt-1">
                  <h3 className="text-sm font-semibold text-[#F4F1EA]">{dailyPuzzle.title}</h3>
                  <span
                    aria-label={`Difficulty: ${dailyDifficulty.level}`}
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-semibold uppercase tracking-wide shrink-0 ${dailyDifficulty.badgeClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${dailyDifficulty.dotClass}`} />
                    <span>Difficulty: {dailyDifficulty.level}</span>
                  </span>
                </div>
                <p className="text-[11px] text-[#9C9990] mt-1">
                  {dailyPuzzle.category} · Est. {dailyPuzzle.rating} · Same puzzle for all players today
                </p>
              </div>
              {solvedToday && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Solved
                </span>
              )}
            </div>

            {solvedToday && mySolveTimeMs !== null ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/8 text-center">
                  <div className="p-2 rounded-md bg-[#101219] border border-white/6">
                    <div className="text-[10px] text-[#9C9990] uppercase">Solve Time</div>
                    <div className="text-sm font-mono-tabular font-semibold text-[#D4A359] mt-0.5">
                      {formatSolveDuration(mySolveTimeMs)}
                    </div>
                  </div>
                  <div className="p-2 rounded-md bg-[#101219] border border-white/6">
                    <div className="text-[10px] text-[#9C9990] uppercase">Mistakes</div>
                    <div className="text-sm font-mono-tabular font-semibold text-[#F4F1EA] mt-0.5">
                      {myMistakes === 0 ? 'Perfect' : myMistakes}
                    </div>
                  </div>
                  <div className="p-2 rounded-md bg-[#101219] border border-white/6">
                    <div className="text-[10px] text-[#9C9990] uppercase">Global Rank</div>
                    <div className="text-sm font-mono-tabular font-semibold text-emerald-400 mt-0.5">
                      {myDailyRank ? `#${myDailyRank}` : authUser ? '—' : 'Local'}
                    </div>
                  </div>
                </div>

                {/* Offer cloud posting if solved offline or before signing in */}
                {!myDailySolve && localDailySolve && !authUser && (
                  <button
                    type="button"
                    disabled={signingIn || !isOnlineNetwork}
                    onClick={async () => {
                      setSigningIn(true);
                      try {
                        await onSignInGoogle();
                      } finally {
                        setSigningIn(false);
                      }
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] text-xs font-semibold disabled:opacity-45 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>
                      {signingIn ? 'Signing in...' : 'Sign in with Google to Post Time'}
                    </span>
                  </button>
                )}

                {!myDailySolve && localDailySolve && authUser && isOnlineNetwork && (
                  <button
                    type="button"
                    disabled={submittingDailySolve}
                    onClick={() => onSubmitLocalDailyToCloud()}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] text-xs font-semibold disabled:opacity-45 cursor-pointer"
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>
                      {submittingDailySolve ? 'Publishing...' : 'Publish Solve Time to Leaderboard'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onStartDailyPuzzle}
                  className="w-full py-2 px-3 rounded-md bg-[#1C202E] hover:bg-[#252A3C] border border-white/10 text-xs font-medium text-[#E6E2D8] cursor-pointer"
                >
                  Review Today’s Position
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-[#C8C4BA] leading-relaxed">
                  You get one official timed run per day. The precision stopwatch starts as soon as
                  you launch the board — solve with zero hints for a clean leaderboard finish.
                </p>
                {isDailyPuzzleActive && (
                  <div className="flex items-center justify-between px-3 py-2 rounded-md bg-[#101219] border border-[#D4A359]/35 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#D4A359] font-medium">
                      <Clock className="w-3.5 h-3.5" />
                      Active Timed Run
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#F4F1EA]">
                      {formatSolveDuration(dailyElapsedMs)}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={onStartDailyPuzzle}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-md bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isDailyPuzzleActive ? 'Focus Daily Board' : 'Start Timed Daily Puzzle'}</span>
                </button>
              </div>
            )}
          </section>

          {/* Persistent Fastest-Solve Leaderboard */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-[#D4A359]" />
                <h3 className="text-xs font-semibold text-[#F4F1EA]">Fastest Solves Today</h3>
              </div>
              <span className="text-[11px] font-mono-tabular text-[#9C9990]">
                {dailyLeaderboard.length} solver{dailyLeaderboard.length === 1 ? '' : 's'}
              </span>
            </div>

            {!isOnlineNetwork ? (
              <div className="p-3 rounded-lg bg-[#151822] border border-white/8 text-xs text-[#9C9990] flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Offline mode — reconnect to sync with the global daily leaderboard.</span>
              </div>
            ) : !authUser ? (
              <div className="p-3.5 rounded-lg bg-[#151822] border border-white/8 space-y-2.5">
                <p className="text-xs text-[#B8B4A9] leading-relaxed">
                  Sign in with Google to view today’s global fastest solve times and record your
                  official daily rank.
                </p>
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={async () => {
                    setSigningIn(true);
                    try {
                      await onSignInGoogle();
                    } finally {
                      setSigningIn(false);
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-[#1C202E] hover:bg-[#262B3D] border border-[#D4A359]/40 text-xs font-semibold text-[#E8C884] cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
                </button>
              </div>
            ) : dailyLeaderboard.length === 0 ? (
              <div className="p-3.5 rounded-lg bg-[#151822] border border-white/8 text-xs text-[#9C9990]">
                No solves recorded yet for {dailyDateKey}. Be the first to claim #1 today!
              </div>
            ) : (
              <div className="space-y-1.5">
                {dailyLeaderboard.slice(0, 25).map((entry, idx) => {
                  const rank = idx + 1;
                  const isMe = authUser?.uid === entry.uid;
                  const rankColor =
                    rank === 1
                      ? 'text-[#F6C86E]'
                      : rank === 2
                        ? 'text-slate-300'
                        : rank === 3
                          ? 'text-amber-500'
                          : 'text-[#8C8980]';
                  return (
                    <div
                      key={entry.solveId}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border ${
                        isMe
                          ? 'bg-[#D4A359]/14 border-[#D4A359]/50'
                          : 'bg-[#151822] border-white/6'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`text-xs font-mono-tabular font-semibold w-6 ${rankColor}`}>
                          #{rank}
                        </span>
                        {entry.photoURL ? (
                          <img
                            src={entry.photoURL}
                            alt={entry.displayName}
                            referrerPolicy="no-referrer"
                            className="w-6 h-6 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-[#242838] flex items-center justify-center text-[10px] font-semibold text-[#D4A359] shrink-0">
                            {entry.displayName.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#F4F1EA] truncate">
                            {entry.displayName}
                            {isMe ? ' (You)' : ''}
                          </div>
                          <div className="text-[10px] text-[#9C9990]">
                            {entry.mistakes === 0
                              ? 'Clean solve · 0 mistakes'
                              : `${entry.mistakes} mistake${entry.mistakes === 1 ? '' : 's'}`}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-mono-tabular font-semibold text-[#D4A359] shrink-0">
                        {formatSolveDuration(entry.solveTimeMs)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 2: OPENING REPERTOIRE PRACTICE MODE */}
      {subTab === 'openings' && (
        <div className="space-y-4">
          {/* Mastery Header */}
          <section className="flex items-center justify-between pb-3 border-b border-white/10 text-xs">
            <div>
              <div className="text-[#9C9990]">Opening Repertoire Trainer</div>
              <div className="text-sm font-semibold text-[#F4F1EA] mt-0.5">
                Play optimal book responses
              </div>
            </div>
            <div className="text-right">
              <div className="text-[#9C9990]">Mastered</div>
              <div className="text-sm font-mono-tabular font-semibold text-[#D4A359]">
                {masteredOpeningIds.length} / {repertoireLines.length}
              </div>
            </div>
          </section>

          {/* Active Repertoire Session Coaching Panel */}
          {activeOpening && (
            <section className="p-3.5 rounded-lg bg-[#151822] border border-[#D4A359]/45 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#D4A359]">
                    <span>{activeOpening.eco}</span>
                    <span>·</span>
                    <span>Playing {activeOpening.side === 'w' ? 'White' : 'Black'}</span>
                  </div>
                  <div className="text-xs font-semibold text-[#F4F1EA] mt-0.5">
                    {activeOpening.name}: {activeOpening.variation}
                  </div>
                </div>
                <span className="text-[11px] font-mono-tabular text-emerald-400 shrink-0">
                  {openingAccuracy}% acc
                </span>
              </div>

              {/* Progress bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[#9C9990] font-mono-tabular">
                  <span>
                    Response {Math.min(activeUserMovesDone, activeUserMovesTotal)} / {activeUserMovesTotal}
                  </span>
                  <span>
                    {openingStatus === 'completed'
                      ? 'Line Mastered'
                      : openingStatus === 'wrong'
                        ? 'Try optimal response'
                        : 'Your move'}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#242836] overflow-hidden">
                  <div
                    className="h-full bg-[#D4A359] transition-all duration-300"
                    style={{
                      width: `${
                        activeUserMovesTotal > 0
                          ? Math.round((activeUserMovesDone / activeUserMovesTotal) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Live Coaching Note */}
              {openingFeedback && (
                <p
                  className={`text-xs leading-relaxed p-2.5 rounded-md border ${
                    openingStatus === 'wrong'
                      ? 'bg-red-500/10 border-red-400/35 text-red-200'
                      : openingStatus === 'completed'
                        ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                        : 'bg-[#101219] border-white/8 text-[#D6D2C9]'
                  }`}
                >
                  {openingFeedback}
                </p>
              )}

              {/* Played book sequence */}
              {openingStepIdx > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {activeOpening.steps.slice(0, openingStepIdx).map((st, idx) => (
                    <span
                      key={`${st.san}-${idx}`}
                      className="px-1.5 py-0.5 rounded bg-[#101219] border border-white/8 text-[11px] font-mono-tabular text-[#D6D2C9]"
                    >
                      {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                      {st.san}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                {openingStatus !== 'completed' && (
                  <button
                    type="button"
                    onClick={onRequestHint}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[#D4A359]/18 hover:bg-[#D4A359]/28 border border-[#D4A359]/45 text-xs font-semibold text-[#E8C884] cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>Show Optimal Move</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRestartOpeningPractice}
                  className="inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md bg-[#1C202E] hover:bg-[#262B3D] border border-white/10 text-xs font-medium text-[#E6E2D8] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restart</span>
                </button>
              </div>
            </section>
          )}

          {/* Side Filter */}
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Lines' },
                { id: 'w', label: 'Play White' },
                { id: 'b', label: 'Play Black' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSideFilter(f.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                  sideFilter === f.id
                    ? 'bg-[#D4A359] text-[#111216] font-semibold'
                    : 'bg-[#171A24] text-[#B8B4A9] hover:text-[#F4F1EA]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Repertoire Catalog */}
          <div className="space-y-2">
            {filteredRepertoire.map((line) => {
              const isActive = activeOpening?.id === line.id;
              const isMastered = masteredOpeningIds.includes(line.id);
              const userStepCount = line.steps.filter(
                (_, idx) => (idx % 2 === 0 ? 'w' : 'b') === line.side
              ).length;
              return (
                <button
                  key={line.id}
                  type="button"
                  onClick={() => onStartOpeningPractice(line)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#D4A359]/16 border-[#D4A359]'
                      : 'bg-[#151822] border-white/8 hover:border-white/22'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-sm border shrink-0 ${
                          line.side === 'w'
                            ? 'bg-[#F4EFE3] border-white/40'
                            : 'bg-[#1F222B] border-[#D4A359]/70'
                        }`}
                      />
                      <span className="text-xs font-semibold text-[#F4F1EA] truncate">
                        {line.name}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono-tabular text-[#D4A359] shrink-0">
                      {line.eco}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#C8C4BA] mt-0.5">{line.variation}</div>
                  <p className="text-[11px] text-[#9C9990] mt-1 leading-snug line-clamp-2">
                    {line.description}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[10px] text-[#8C8980]">
                    <span className="inline-flex items-center gap-1 font-mono-tabular">
                      <BookOpen className="w-3 h-3" />
                      {userStepCount} responses · {line.difficulty}
                    </span>
                    {isMastered ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3 h-3" />
                        Mastered
                      </span>
                    ) : (
                      <span className="text-[#D4A359] font-medium">Practice →</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: CURATED TACTICAL PUZZLES & LOCAL GAME HISTORY */}
      {subTab === 'puzzles' && (
        <div className="space-y-4">
          {/* Puzzle Stats */}
          <section className="flex items-center justify-between pb-3 border-b border-white/10 text-xs">
            <div>
              <div className="text-[#9C9990]">Puzzle Rating</div>
              <div className="text-lg font-mono-tabular font-semibold text-[#D4A359]">{puzzleRating}</div>
            </div>
            <div className="text-right">
              <div className="text-[#9C9990]">Streak · Solved</div>
              <div className="text-sm font-mono-tabular text-[#F4F1EA]">
                {puzzleStreak} · {solvedPuzzleIds.length}/{puzzles.length}
              </div>
            </div>
          </section>

          {/* Adaptive Training Recommendation */}
          <section className="p-3 rounded-lg bg-[#151822] border border-[#D4A359]/25 space-y-1">
            <div className="text-xs font-semibold text-[#D4A359]">Adaptive Training Focus</div>
            <p className="text-xs text-[#D6D2C9] leading-relaxed">{adaptiveTip}</p>
            {gamesWithReview.length > 0 && (
              <p className="text-[11px] text-[#9C9990] font-mono-tabular">
                Based on {gamesWithReview.length} analyzed local match{gamesWithReview.length > 1 ? 'es' : ''}.
              </p>
            )}
          </section>

          {/* Category filter */}
          <div className="flex flex-wrap gap-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setPuzzleFilter(cat)}
                className={`px-2.5 py-1 rounded text-[11px] transition-colors cursor-pointer ${
                  puzzleFilter === cat
                    ? 'bg-[#D4A359] text-[#111216] font-semibold'
                    : 'bg-[#171A24] text-[#B8B4A9] hover:text-[#F4F1EA]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Curated Puzzle List */}
          <div className="space-y-1.5">
            {filteredPuzzles.map((puz) => {
              const solved = solvedPuzzleIds.includes(puz.id);
              const active = activePuzzleId === puz.id && !isDailyPuzzleActive;
              const diff = getPuzzleDifficulty(puz);
              return (
                <button
                  key={puz.id}
                  type="button"
                  onClick={() => onStartPuzzle(puz)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D4A359]/18 border-[#D4A359]'
                      : 'bg-[#151822] border-white/8 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#F4F1EA] truncate">{puz.title}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[9px] font-semibold uppercase tracking-wide ${diff.badgeClass}`}
                      >
                        {diff.level}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-[#D4A359]">
                        {puz.rating}
                      </span>
                    </div>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[#9C9990]">
                    <span>{puz.category}</span>
                    {solved && <span className="text-emerald-400">Solved</span>}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Local Saved Game History */}
          <section className="pt-4 border-t border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#F4F1EA]">Local Game History</h3>
              <span className="text-[11px] font-mono-tabular text-[#9C9990]">
                {savedGames.length} saved
              </span>
            </div>

            {savedGames.length === 0 ? (
              <p className="text-xs text-[#9C9990]">
                Finished offline matches are saved locally here for replay and review.
              </p>
            ) : (
              <div className="space-y-1.5">
                {savedGames.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#151822] border border-white/8"
                  >
                    <button
                      type="button"
                      onClick={() => onLoadSavedGame(rec)}
                      className="flex-1 text-left cursor-pointer min-w-0"
                    >
                      <div className="flex items-center gap-2 text-xs text-[#F4F1EA]">
                        <span className="font-mono-tabular text-[#D4A359] font-semibold">
                          {rec.result}
                        </span>
                        <span className="truncate">{rec.openingName}</span>
                      </div>
                      <div className="text-[11px] text-[#9C9990] mt-0.5 truncate">
                        {rec.reason} · {Math.ceil(rec.movesCount / 2)} moves
                        {typeof rec.whiteAccuracy === 'number' ? ` · ${rec.whiteAccuracy}% acc` : ''}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSavedGame(rec.id)}
                      aria-label="Delete saved game"
                      className="p-1.5 rounded text-[#7D7A72] hover:text-red-400 hover:bg-white/6 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
