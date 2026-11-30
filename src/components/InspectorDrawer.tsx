import { useMemo, useState } from 'react';
import {
  X,
  Lightbulb,
  BookOpen,
  BarChart3,
  Puzzle,
  Copy,
  Check,
  ChevronFirst,
  ChevronLeft,
  ChevronRight,
  ChevronLast,
  ShieldAlert,
  Sparkles,
  SlidersHorizontal,
  Share2,
  Volume2,
  VolumeX,
  Play,
  Lock,
  Unlock,
  Globe,
  Hash,
  Zap,
  Clock,
  Mic,
  Maximize2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  BOARD_THEMES,
  type AudioSettings,
  type BoardThemeId,
  type ChessPuzzle,
  type CoachMessage,
  type DailyPuzzleSolveDoc,
  type EngineAnalysisResult,
  type GameReviewReport,
  type LocalDailySolveRecord,
  type MatchChatMessage,
  type MoveClassification,
  type OnlineMatchDoc,
  type OpeningRepertoireLine,
  type PlayerProfile,
  type ProgressiveHint,
  type SavedGameRecord,
} from '../types/chess';
import type { OpeningEntry } from '../data/openings';
import { formatEvalScore } from '../engine/tacticsAnalyzer';
import { soundEngine } from '../audio/soundEngine';
import { computeMovePacingSummary, formatMoveDurationMs } from '../utils/moveTiming';
import type { EntitlementState } from '../platform/entitlements';
import type { LocalMatchSummary, LocalPlayerIdentity } from '../platform/localProfile';
import { AdCampaignBanner } from './AdCampaignBanner';
import { MonetizationPanel } from './MonetizationPanel';
import { OnlineHubTab, type OnlineSubView } from './OnlineHubTab';
import { AcademyTrainingTab, type AcademySubTab } from './AcademyTrainingTab';

export type DrawerTab = 'online' | 'coach' | 'moves' | 'review' | 'academy' | 'settings';
export type { AcademySubTab, OnlineSubView };

interface InspectorDrawerProps {
  open: boolean;
  activeTab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
  onClose: () => void;
  // Coach & Engine
  engineAnalysis: EngineAnalysisResult | null;
  analyzingPosition: boolean;
  progressiveHint: ProgressiveHint | null;
  onRequestHintLevel: (nextLevel?: 1 | 2 | 3 | 4 | 5) => void;
  onClearHint: () => void;
  showThreatMap: boolean;
  onToggleThreatMap: () => void;
  showThreatArrow: boolean;
  onToggleThreatArrow: () => void;
  showCandidateArrows: boolean;
  onToggleCandidateArrows: () => void;
  coachMessages: CoachMessage[];
  onAskCoach: (q: 'best' | 'threat' | 'position' | 'tactics' | 'lastMove') => void;
  // Moves & PGN/FEN
  sanHistory: string[];
  moveTimesMs: number[];
  startTurn?: 'w' | 'b';
  viewPly: number;
  onJumpToPly: (ply: number) => void;
  opening: OpeningEntry | null;
  currentFen: string;
  currentPgn: string;
  onImportFenOrPgn: (input: string) => string | null;
  // Review
  reviewReport: GameReviewReport | null;
  reviewLoading: boolean;
  onRunReview: () => void;
  // Academy & Saved History
  puzzles: ChessPuzzle[];
  activePuzzleId: string | null;
  solvedPuzzleIds: string[];
  puzzleSolvedDates: string[];
  puzzleRating: number;
  puzzleStreak: number;
  onStartPuzzle: (puzzle: ChessPuzzle) => void;
  savedGames: SavedGameRecord[];
  onLoadSavedGame: (record: SavedGameRecord) => void;
  onDeleteSavedGame: (id: string) => void;
  // Audio & Appearance Settings
  audioSettings: AudioSettings;
  onUpdateAudioSettings: (next: AudioSettings) => void;
  theme: BoardThemeId;
  onChangeTheme: (theme: BoardThemeId) => void;
  cameraLocked: boolean;
  onToggleCameraLock: () => void;
  showCoordinates: boolean;
  onToggleShowCoordinates: () => void;
  animateMoves: boolean;
  onToggleAnimateMoves: () => void;
  boardScale: number;
  onChangeBoardScale: (scale: number) => void;
  // Online Multiplayer, Auth & Profile
  authUser: User | null;
  authLoading: boolean;
  isOnlineNetwork: boolean;
  playerProfile: PlayerProfile | null;
  localIdentity: LocalPlayerIdentity;
  localSummary: LocalMatchSummary;
  leaderboard: PlayerProfile[];
  openMatches: OnlineMatchDoc[];
  myOnlineMatches: OnlineMatchDoc[];
  activeOnlineMatch: OnlineMatchDoc | null;
  onlineSubView: OnlineSubView;
  onOnlineSubViewChange: (view: OnlineSubView) => void;
  onSignInGoogle: () => Promise<void>;
  onSignInEmail: (email: string, password: string) => Promise<void>;
  onSignUpEmail: (email: string, password: string, displayName: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<boolean>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onUpdateProfile: (displayName: string, bio: string) => Promise<void>;
  onCreateOnlineMatch: (opts: {
    preferredColor: 'w' | 'b' | 'random';
    timeControlId: string;
    isPublic: boolean;
  }) => Promise<void>;
  onJoinOnlineMatch: (codeOrId: string) => Promise<string | null>;
  onQuickMatch: (timeControlId: string) => Promise<{ action: 'joined' | 'created'; match?: OnlineMatchDoc; error?: string }>;
  onOpenExistingMatch: (match: OnlineMatchDoc) => void;
  onAbortWaitingMatch: (matchId: string) => Promise<void>;
  onReplayOnlineMatch: (match: OnlineMatchDoc) => void;
  onStartOfflineSetup: () => void;
  matchMessages: MatchChatMessage[];
  onSendMatchMessage: (text: string) => Promise<void>;
  // Daily Puzzle & Opening Repertoire Practice
  academySubTab: AcademySubTab;
  onAcademySubTabChange: (tab: AcademySubTab) => void;
  dailyDateKey: string;
  dailyPuzzle: ChessPuzzle;
  isDailyPuzzleActive: boolean;
  dailyElapsedMs: number;
  dailyLeaderboard: DailyPuzzleSolveDoc[];
  myDailySolve: DailyPuzzleSolveDoc | null;
  localDailySolve: LocalDailySolveRecord | null;
  submittingDailySolve: boolean;
  onStartDailyPuzzle: () => void;
  onSubmitLocalDailyToCloud: () => Promise<void>;
  repertoireLines: OpeningRepertoireLine[];
  activeOpening: OpeningRepertoireLine | null;
  openingStepIdx: number;
  openingStatus: 'ready' | 'correct' | 'wrong' | 'completed';
  openingFeedback: string;
  openingMistakes: number;
  masteredOpeningIds: string[];
  onStartOpeningPractice: (line: OpeningRepertoireLine) => void;
  onRestartOpeningPractice: () => void;
  // Enterprise Licensing & Ad Readiness
  entitlement: EntitlementState;
  onUpdateEntitlement: (next: EntitlementState) => void;
}

const CLASS_COLORS: Record<MoveClassification, string> = {
  Brilliant: 'text-cyan-300',
  Best: 'text-emerald-400',
  Excellent: 'text-emerald-300',
  Good: 'text-[#D6D2C9]',
  Inaccuracy: 'text-amber-300',
  Mistake: 'text-orange-400',
  Blunder: 'text-red-400',
  'Missed Win': 'text-rose-400',
};

export function InspectorDrawer({
  open,
  activeTab,
  onTabChange,
  onClose,
  engineAnalysis,
  analyzingPosition,
  progressiveHint,
  onRequestHintLevel,
  onClearHint,
  showThreatMap,
  onToggleThreatMap,
  showThreatArrow,
  onToggleThreatArrow,
  showCandidateArrows,
  onToggleCandidateArrows,
  coachMessages,
  onAskCoach,
  sanHistory,
  moveTimesMs,
  startTurn = 'w',
  viewPly,
  onJumpToPly,
  opening,
  currentFen,
  currentPgn,
  onImportFenOrPgn,
  reviewReport,
  reviewLoading,
  onRunReview,
  puzzles,
  activePuzzleId,
  solvedPuzzleIds,
  puzzleSolvedDates,
  puzzleRating,
  puzzleStreak,
  onStartPuzzle,
  savedGames,
  onLoadSavedGame,
  onDeleteSavedGame,
  audioSettings,
  onUpdateAudioSettings,
  theme,
  onChangeTheme,
  cameraLocked,
  onToggleCameraLock,
  showCoordinates,
  onToggleShowCoordinates,
  animateMoves,
  onToggleAnimateMoves,
  boardScale,
  onChangeBoardScale,
  authUser,
  authLoading,
  isOnlineNetwork,
  playerProfile,
  localIdentity,
  localSummary,
  leaderboard,
  openMatches,
  myOnlineMatches,
  activeOnlineMatch,
  onlineSubView,
  onOnlineSubViewChange,
  onSignInGoogle,
  onSignInEmail,
  onSignUpEmail,
  onResendVerification,
  onRefreshVerification,
  onSendPasswordReset,
  onSignOut,
  onUpdateProfile,
  onCreateOnlineMatch,
  onJoinOnlineMatch,
  onQuickMatch,
  onOpenExistingMatch,
  onAbortWaitingMatch,
  onReplayOnlineMatch,
  onStartOfflineSetup,
  matchMessages,
  onSendMatchMessage,
  academySubTab,
  onAcademySubTabChange,
  dailyDateKey,
  dailyPuzzle,
  isDailyPuzzleActive,
  dailyElapsedMs,
  dailyLeaderboard,
  myDailySolve,
  localDailySolve,
  submittingDailySolve,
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
  entitlement,
  onUpdateEntitlement,
}: InspectorDrawerProps) {
  const [copiedKey, setCopiedKey] = useState<'fen' | 'pgn' | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const movePacing = useMemo(
    () => computeMovePacingSummary(sanHistory, moveTimesMs, startTurn),
    [sanHistory, moveTimesMs, startTurn]
  );

  if (!open) return null;

  const copyText = async (text: string, key: 'fen' | 'pgn') => {
    soundEngine.playUiClick();
    setCopyError(null);
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } else {
      setCopyError('Clipboard access blocked by browser. Select and copy from the preview below.');
    }
  };

  const handleImport = () => {
    if (!importText.trim()) return;
    const err = onImportFenOrPgn(importText.trim());
    if (err) {
      setImportError(err);
    } else {
      setImportError(null);
      setImportText('');
    }
  };

  // Group SAN moves into pairs (1. e4 e5)
  const moveRows: Array<{ moveNumber: number; white?: string; black?: string; wPly: number; bPly: number }> = [];
  for (let i = 0; i < sanHistory.length; i += 2) {
    moveRows.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: sanHistory[i],
      black: sanHistory[i + 1],
      wPly: i + 1,
      bPly: i + 2,
    });
  }

  return (
    <aside
      className="fixed top-0 right-0 bottom-0 z-40 w-full max-w-[400px] bg-[#101219] border-l border-white/10 shadow-2xl flex flex-col"
      aria-label="Chess Analysis and Training Inspector"
    >
      {/* Header + Tabs */}
      <div className="px-4 pt-4 pb-3 border-b border-white/10">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-sm font-semibold tracking-wider text-[#F4F1EA]">
            Studio Inspector
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="p-1.5 rounded-md text-[#9C9990] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-6 gap-1 bg-[#171A24] p-1 rounded-lg">
          {(
            [
              { id: 'online', label: 'Online', icon: Globe },
              { id: 'coach', label: 'Coach', icon: Lightbulb },
              { id: 'moves', label: 'Moves', icon: BookOpen },
              { id: 'review', label: 'Review', icon: BarChart3 },
              { id: 'academy', label: 'Drills', icon: Puzzle },
              { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                title={t.label}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-md text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#D4A359] text-[#111216] font-semibold'
                    : 'text-[#B8B4A9] hover:text-[#F4F1EA]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto chess-scroll p-4 space-y-5">
        {/* TAB 0: ONLINE MULTIPLAYER, GOOGLE AUTH, PROFILE & RANKINGS */}
        {activeTab === 'online' && (
          <>
            <OnlineHubTab
              authUser={authUser}
              authLoading={authLoading}
              isOnlineNetwork={isOnlineNetwork}
              playerProfile={playerProfile}
              localIdentity={localIdentity}
              localSummary={localSummary}
              leaderboard={leaderboard}
              openMatches={openMatches}
              myMatches={myOnlineMatches}
              activeOnlineMatch={activeOnlineMatch}
              subView={onlineSubView}
              onSubViewChange={onOnlineSubViewChange}
              onSignInGoogle={onSignInGoogle}
              onSignInEmail={onSignInEmail}
              onSignUpEmail={onSignUpEmail}
              onResendVerification={onResendVerification}
              onRefreshVerification={onRefreshVerification}
              onSendPasswordReset={onSendPasswordReset}
              onSignOut={onSignOut}
              onUpdateProfile={onUpdateProfile}
              onCreateOnlineMatch={onCreateOnlineMatch}
              onJoinOnlineMatch={onJoinOnlineMatch}
              onQuickMatch={onQuickMatch}
              onOpenExistingMatch={onOpenExistingMatch}
              onAbortWaitingMatch={onAbortWaitingMatch}
              onReplayOnlineMatch={onReplayOnlineMatch}
              onStartOfflineSetup={onStartOfflineSetup}
              matchMessages={matchMessages}
              onSendMatchMessage={onSendMatchMessage}
              puzzleSolvedDates={puzzleSolvedDates}
              dailyDateKey={dailyDateKey}
              puzzleRating={puzzleRating}
              solvedPuzzlesCount={solvedPuzzleIds.length}
              onStartDailyPuzzle={onStartDailyPuzzle}
            />
            <AdCampaignBanner
              placement="lobby_banner"
              entitlement={entitlement}
              onUpgradeClick={() => onTabChange('settings')}
            />
          </>
        )}
        {/* TAB 1: AI COACH & PROGRESSIVE HINTS */}
        {activeTab === 'coach' && (
          <>
            {/* Progressive 5-Level Hint Engine */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#F4F1EA]">Progressive Smart Hint</h3>
                <span className="text-[11px] font-mono-tabular text-[#9C9990]">
                  {progressiveHint ? `Level ${progressiveHint.level} / 5` : 'Engine Ready'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onRequestHintLevel()}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  {progressiveHint
                    ? progressiveHint.level < 5
                      ? `Reveal Level ${progressiveHint.level + 1}`
                      : 'Best Move Revealed'
                    : 'Get Level 1 Hint'}
                </button>
                {progressiveHint && (
                  <button
                    type="button"
                    onClick={onClearHint}
                    className="px-3 py-2 rounded-lg bg-[#1A1D27] hover:bg-[#232735] text-xs text-[#C8C4BA] border border-white/10 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              {progressiveHint && (
                <div className="space-y-2 pt-2 border-t border-white/8 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-[#9C9990]">
                    <span>{progressiveHint.tacticTag}</span>
                    <span className="font-mono-tabular text-emerald-400">
                      Eval {progressiveHint.scoreLabel}
                    </span>
                  </div>
                  <p className="text-[#E6E2D8] leading-relaxed">
                    <span className="text-[#D4A359] font-medium">L1 Focus:</span> {progressiveHint.zoneText}
                  </p>
                  {progressiveHint.level >= 2 && (
                    <p className="text-[#E6E2D8] leading-relaxed">
                      <span className="text-[#D4A359] font-medium">L2 Piece:</span> {progressiveHint.pieceText}
                    </p>
                  )}
                  {progressiveHint.level >= 3 && (
                    <p className="text-[#E6E2D8] leading-relaxed">
                      <span className="text-[#D4A359] font-medium">L3 Target:</span> {progressiveHint.targetSquareText}
                    </p>
                  )}
                  {progressiveHint.level >= 4 && (
                    <p className="text-[#E6E2D8] leading-relaxed">
                      <span className="text-[#D4A359] font-medium">L4 Idea:</span> {progressiveHint.tacticalIdeaText}
                    </p>
                  )}
                  {progressiveHint.level >= 5 && (
                    <p className="text-emerald-300 leading-relaxed font-medium">
                      L5 Best Move: {progressiveHint.fullMoveText}
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Visual Board Overlays */}
            <section className="pt-4 border-t border-white/10 space-y-2.5">
              <h3 className="text-xs font-semibold text-[#F4F1EA]">Board Visual Aids</h3>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={onToggleThreatMap}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs border transition-colors cursor-pointer ${
                    showThreatMap
                      ? 'bg-red-500/15 border-red-400/50 text-[#F4F1EA]'
                      : 'bg-[#171A24] border-white/8 text-[#B8B4A9] hover:text-[#F4F1EA]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
                    Threat &amp; Hanging Piece Map
                  </span>
                  <span className="font-mono-tabular text-[11px]">{showThreatMap ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleThreatArrow}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs border transition-colors cursor-pointer ${
                    showThreatArrow
                      ? 'bg-red-500/15 border-red-400/50 text-[#F4F1EA]'
                      : 'bg-[#171A24] border-white/8 text-[#B8B4A9] hover:text-[#F4F1EA]'
                  }`}
                >
                  <span>Opponent Threat Arrow (Red)</span>
                  <span className="font-mono-tabular text-[11px]">{showThreatArrow ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleCandidateArrows}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs border transition-colors cursor-pointer ${
                    showCandidateArrows
                      ? 'bg-sky-500/15 border-sky-400/50 text-[#F4F1EA]'
                      : 'bg-[#171A24] border-white/8 text-[#B8B4A9] hover:text-[#F4F1EA]'
                  }`}
                >
                  <span>Engine Candidate Arrows (Green / Blue)</span>
                  <span className="font-mono-tabular text-[11px]">{showCandidateArrows ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </section>

            {/* Live Multi-PV Engine Lines */}
            <section className="pt-4 border-t border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#F4F1EA]">Engine Lines (Multi-PV)</h3>
                <span className="text-[11px] font-mono-tabular text-[#9C9990]">
                  {analyzingPosition
                    ? 'Calculating...'
                    : engineAnalysis
                      ? `Depth ${engineAnalysis.depth} · ${engineAnalysis.nodes.toLocaleString()} nodes`
                      : 'Idle'}
                </span>
              </div>
              {engineAnalysis && engineAnalysis.lines.length > 0 ? (
                <div className="space-y-1.5">
                  {engineAnalysis.lines.map((line, i) => (
                    <div
                      key={`${line.uci}-${i}`}
                      className="flex items-baseline gap-2.5 px-2.5 py-2 rounded-md bg-[#171A24] text-xs"
                    >
                      <span
                        className={`font-mono-tabular font-semibold w-12 shrink-0 ${
                          line.scoreCp >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatEvalScore(line.scoreCp, line.mateIn)}
                      </span>
                      <span className="font-mono-tabular text-[#E6E2D8] truncate">
                        {line.pvSan.join(' ')}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#9C9990]">Play a move or click a coach question to evaluate.</p>
              )}
            </section>

            {/* Interactive Grounded AI Chess Coach */}
            <section className="pt-4 border-t border-white/10 space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#D4A359]" />
                <h3 className="text-xs font-semibold text-[#F4F1EA]">Ask the Chess Coach</h3>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'best', label: 'What should I play?' },
                    { id: 'threat', label: 'Opponent threat?' },
                    { id: 'tactics', label: 'Hanging pieces & tactics' },
                    { id: 'lastMove', label: 'Evaluate last move' },
                    { id: 'position', label: 'Explain position' },
                  ] as const
                ).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onAskCoach(q.id)}
                    className="px-2.5 py-1.5 rounded-md bg-[#181B25] hover:bg-[#232736] border border-white/10 text-[11px] text-[#E6E2D8] transition-colors cursor-pointer"
                  >
                    {q.label}
                  </button>
                ))}
              </div>

              {coachMessages.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  {coachMessages.slice(-6).map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-lg text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-[#1A1D28] text-[#B8B4A9] ml-6'
                          : 'bg-[#151822] border border-[#D4A359]/25 text-[#F4F1EA]'
                      }`}
                    >
                      <p>{msg.text}</p>
                      {(msg.evalTag || msg.pvLine) && (
                        <div className="mt-1.5 pt-1.5 border-t border-white/8 flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#9C9990]">
                          {msg.pvLine && <span className="truncate">Line: {msg.pvLine}</span>}
                          {msg.evalTag && <span className="text-[#D4A359] shrink-0">{msg.evalTag}</span>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* TAB 2: MOVES, OPENING & PGN/FEN */}
        {activeTab === 'moves' && (
          <>
            {opening && (
              <section className="pb-3 border-b border-white/10">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#F4F1EA]">{opening.name}</span>
                  <span className="font-mono-tabular text-[#D4A359]">{opening.eco}</span>
                </div>
                <p className="mt-1 text-xs text-[#9C9990] leading-relaxed">{opening.idea}</p>
              </section>
            )}

            {/* Replay Controls */}
            <div className="flex items-center justify-between gap-1 bg-[#171A24] p-1 rounded-lg">
              <button
                type="button"
                onClick={() => onJumpToPly(0)}
                disabled={viewPly === 0}
                aria-label="Start position"
                className="flex-1 py-1.5 flex items-center justify-center rounded text-[#C8C4BA] hover:bg-white/8 disabled:opacity-30 cursor-pointer"
              >
                <ChevronFirst className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onJumpToPly(Math.max(0, viewPly - 1))}
                disabled={viewPly === 0}
                aria-label="Previous move"
                className="flex-1 py-1.5 flex items-center justify-center rounded text-[#C8C4BA] hover:bg-white/8 disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-[11px] font-mono-tabular text-[#9C9990]">
                {viewPly} / {sanHistory.length}
              </span>
              <button
                type="button"
                onClick={() => onJumpToPly(Math.min(sanHistory.length, viewPly + 1))}
                disabled={viewPly >= sanHistory.length}
                aria-label="Next move"
                className="flex-1 py-1.5 flex items-center justify-center rounded text-[#C8C4BA] hover:bg-white/8 disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onJumpToPly(sanHistory.length)}
                disabled={viewPly >= sanHistory.length}
                aria-label="Latest move"
                className="flex-1 py-1.5 flex items-center justify-center rounded text-[#C8C4BA] hover:bg-white/8 disabled:opacity-30 cursor-pointer"
              >
                <ChevronLast className="w-4 h-4" />
              </button>
            </div>

            {/* Critical Moments Summary: Brilliancies & Blunders */}
            {sanHistory.length > 0 && (
              <section className="rounded-lg bg-[#141720] border border-white/10 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Sparkles className="w-3.5 h-3.5 text-[#D4A359] shrink-0" />
                    <h3 className="text-xs font-semibold text-[#F4F1EA] truncate">
                      Brilliancies &amp; Critical Blunders
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onRunReview();
                    }}
                    disabled={reviewLoading}
                    className="px-2 py-1 rounded bg-[#D4A359]/18 hover:bg-[#D4A359]/28 border border-[#D4A359]/45 text-[10px] font-semibold text-[#E8C884] disabled:opacity-45 cursor-pointer shrink-0"
                  >
                    {reviewLoading ? 'Scanning...' : reviewReport ? 'Re-Scan' : 'Scan Match'}
                  </button>
                </div>

                {!reviewReport ? (
                  <p className="text-[11px] text-[#9C9990] leading-relaxed">
                    Run a quick engine scan to surface the match&apos;s sharpest brilliancies,
                    missed wins, and critical blunders right beside the move list.
                  </p>
                ) : (() => {
                  const brilliancies = reviewReport.moves.filter(
                    (m) => m.classification === 'Brilliant'
                  );
                  const criticalErrors = reviewReport.moves
                    .filter(
                      (m) =>
                        m.classification === 'Blunder' ||
                        m.classification === 'Missed Win' ||
                        m.classification === 'Mistake'
                    )
                    .sort((a, b) => {
                      const rank = (c: MoveClassification) =>
                        c === 'Blunder' ? 3 : c === 'Missed Win' ? 2 : 1;
                      const rDiff = rank(b.classification) - rank(a.classification);
                      return rDiff !== 0 ? rDiff : b.cpLoss - a.cpLoss;
                    });
                  const blunderCount =
                    reviewReport.counts.w.Blunder +
                    reviewReport.counts.b.Blunder +
                    reviewReport.counts.w['Missed Win'] +
                    reviewReport.counts.b['Missed Win'];
                  const mistakeCount =
                    reviewReport.counts.w.Mistake + reviewReport.counts.b.Mistake;

                  const topBrilliancies = brilliancies.slice(0, 3);
                  const topErrors = criticalErrors.slice(0, 4);

                  return (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        <div className="rounded-md bg-cyan-500/10 border border-cyan-400/25 px-2 py-1.5">
                          <div className="text-xs font-mono-tabular font-bold text-cyan-300">
                            {brilliancies.length}
                          </div>
                          <div className="text-[9px] uppercase tracking-wider text-cyan-200/80">
                            Brilliant
                          </div>
                        </div>
                        <div className="rounded-md bg-red-500/10 border border-red-400/25 px-2 py-1.5">
                          <div className="text-xs font-mono-tabular font-bold text-red-400">
                            {blunderCount}
                          </div>
                          <div className="text-[9px] uppercase tracking-wider text-red-300/80">
                            Blunders
                          </div>
                        </div>
                        <div className="rounded-md bg-orange-500/10 border border-orange-400/25 px-2 py-1.5">
                          <div className="text-xs font-mono-tabular font-bold text-orange-300">
                            {mistakeCount}
                          </div>
                          <div className="text-[9px] uppercase tracking-wider text-orange-200/80">
                            Mistakes
                          </div>
                        </div>
                      </div>

                      {topBrilliancies.length === 0 && topErrors.length === 0 ? (
                        <p className="text-[11px] text-emerald-300/90">
                          Clean, disciplined play — no major blunders detected so far.
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-44 overflow-y-auto chess-scroll pr-0.5">
                          {topBrilliancies.map((m) => (
                            <button
                              key={`bril-${m.ply}`}
                              type="button"
                              onClick={() => onJumpToPly(m.ply)}
                              className={`w-full text-left px-2.5 py-1.5 rounded-md border transition-colors cursor-pointer ${
                                viewPly === m.ply
                                  ? 'bg-cyan-500/20 border-cyan-300/60'
                                  : 'bg-[#10131C] border-cyan-400/25 hover:border-cyan-400/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-mono-tabular font-semibold text-[#F4F1EA]">
                                  {m.moveNumber}
                                  {m.color === 'w' ? '. ' : '... '}
                                  {m.san}
                                  <span className="text-cyan-300 ml-0.5">!!</span>
                                </span>
                                <span className="text-[10px] font-semibold text-cyan-300">
                                  Brilliant
                                </span>
                              </div>
                              <div className="text-[10px] text-[#9C9990] mt-0.5">
                                {m.color === 'w' ? 'White' : 'Black'} found a decisive tactical shot
                              </div>
                            </button>
                          ))}

                          {topErrors.map((m) => {
                            const isBlunder =
                              m.classification === 'Blunder' || m.classification === 'Missed Win';
                            const tag = isBlunder ? '??' : '?';
                            const evalDrop =
                              m.cpLoss > 0 ? `-${(m.cpLoss / 100).toFixed(1)}` : 'Swing';
                            return (
                              <button
                                key={`err-${m.ply}`}
                                type="button"
                                onClick={() => onJumpToPly(m.ply)}
                                className={`w-full text-left px-2.5 py-1.5 rounded-md border transition-colors cursor-pointer ${
                                  viewPly === m.ply
                                    ? isBlunder
                                      ? 'bg-red-500/20 border-red-400/60'
                                      : 'bg-orange-500/20 border-orange-400/60'
                                    : isBlunder
                                      ? 'bg-[#10131C] border-red-400/25 hover:border-red-400/50'
                                      : 'bg-[#10131C] border-orange-400/20 hover:border-orange-400/45'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-mono-tabular font-semibold text-[#F4F1EA]">
                                    {m.moveNumber}
                                    {m.color === 'w' ? '. ' : '... '}
                                    {m.san}
                                    <span
                                      className={
                                        isBlunder ? 'text-red-400 ml-0.5' : 'text-orange-400 ml-0.5'
                                      }
                                    >
                                      {tag}
                                    </span>
                                  </span>
                                  <span
                                    className={`text-[10px] font-semibold ${
                                      CLASS_COLORS[m.classification]
                                    }`}
                                  >
                                    {m.classification} · {evalDrop}
                                  </span>
                                </div>
                                {m.bestMoveSan && m.bestMoveSan !== m.san && (
                                  <div className="text-[10px] text-[#9C9990] mt-0.5">
                                    Engine preferred{' '}
                                    <span className="font-mono-tabular text-[#D4A359]">
                                      {m.bestMoveSan}
                                    </span>
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </section>
            )}

            {/* Visual Move-Time & Pacing Log */}
            {sanHistory.length > 0 && (
              <section
                aria-label="Move Pacing and Time Log"
                className="rounded-lg bg-[#141720] border border-white/10 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-[#D4A359] shrink-0" />
                    <h3 className="text-xs font-semibold text-[#F4F1EA] truncate">
                      Move Time &amp; Pacing Log
                    </h3>
                  </div>
                  <span className="text-[10px] font-mono-tabular text-[#9C9990]">
                    Total {formatMoveDurationMs(movePacing.totalDurationMs)}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded-md bg-[#10131C] border border-white/8 px-2 py-1.5">
                    <div className="text-[11px] font-mono-tabular font-semibold text-[#F4F1EA]">
                      {movePacing.white.movesCount > 0
                        ? formatMoveDurationMs(movePacing.white.avgMs)
                        : '—'}
                    </div>
                    <div className="text-[9px] uppercase tracking-wider text-[#9C9990]">
                      White Avg
                    </div>
                  </div>
                  <div className="rounded-md bg-[#10131C] border border-white/8 px-2 py-1.5">
                    <div className="text-[11px] font-mono-tabular font-semibold text-[#D4A359]">
                      {movePacing.black.movesCount > 0
                        ? formatMoveDurationMs(movePacing.black.avgMs)
                        : '—'}
                    </div>
                    <div className="text-[9px] uppercase tracking-wider text-[#9C9990]">
                      Black Avg
                    </div>
                  </div>
                  <div className="rounded-md bg-[#10131C] border border-white/8 px-2 py-1.5">
                    <div className="text-[11px] font-mono-tabular font-semibold text-amber-300">
                      {movePacing.totalDurationMs > 0
                        ? formatMoveDurationMs(movePacing.maxDurationMs)
                        : '—'}
                    </div>
                    <div className="text-[9px] uppercase tracking-wider text-[#9C9990]">
                      Slowest
                    </div>
                  </div>
                </div>

                <div className="space-y-1 max-h-40 overflow-y-auto chess-scroll pr-1">
                  {movePacing.entries.map((entry) => {
                    const widthPct =
                      entry.durationMs > 0
                        ? Math.max(8, Math.round((entry.durationMs / movePacing.maxDurationMs) * 100))
                        : 6;
                    const isSlowest =
                      entry.durationMs > 0 && entry.durationMs === movePacing.maxDurationMs;
                    const isSelected = viewPly === entry.ply;
                    return (
                      <button
                        key={`pace-${entry.ply}`}
                        type="button"
                        onClick={() => onJumpToPly(entry.ply)}
                        className={`w-full grid grid-cols-[56px_1fr_50px] items-center gap-2 px-2 py-1 rounded text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#D4A359]/18 border border-[#D4A359]/50'
                            : 'bg-[#10131C] hover:bg-[#181C28] border border-transparent'
                        }`}
                      >
                        <span className="text-[10px] font-mono-tabular text-[#E6E2D8] truncate">
                          {entry.moveNumber}
                          {entry.color === 'w' ? '.' : '...'} {entry.san}
                        </span>
                        <div className="h-2 rounded-full bg-[#1C202C] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              entry.color === 'w'
                                ? isSlowest
                                  ? 'bg-amber-300'
                                  : 'bg-[#EAE4D7]'
                                : isSlowest
                                  ? 'bg-orange-400'
                                  : 'bg-[#D4A359]'
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono-tabular text-right text-[#B8B4A9]">
                          {entry.durationMs > 0 ? formatMoveDurationMs(entry.durationMs) : '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Move Notation Table */}
            <section className="space-y-1">
              {moveRows.length === 0 ? (
                <p className="text-xs text-[#9C9990] py-6 text-center">
                  No moves played yet. Select a piece on the board to begin.
                </p>
              ) : (
                moveRows.map((row) => {
                  const wMeta = reviewReport?.moves.find((m) => m.ply === row.wPly);
                  const bMeta = reviewReport?.moves.find((m) => m.ply === row.bPly);
                  const wTimeMs = moveTimesMs[row.wPly - 1] ?? 0;
                  const bTimeMs = moveTimesMs[row.bPly - 1] ?? 0;
                  const badgeFor = (cls?: MoveClassification) => {
                    if (cls === 'Brilliant') return { sym: '!!', clsName: 'text-cyan-300' };
                    if (cls === 'Blunder' || cls === 'Missed Win')
                      return { sym: '??', clsName: 'text-red-400' };
                    if (cls === 'Mistake') return { sym: '?', clsName: 'text-orange-400' };
                    if (cls === 'Inaccuracy') return { sym: '?!', clsName: 'text-amber-300' };
                    return null;
                  };
                  const wBadge = badgeFor(wMeta?.classification);
                  const bBadge = badgeFor(bMeta?.classification);

                  return (
                    <div
                      key={row.moveNumber}
                      className="grid grid-cols-[36px_1fr_1fr] items-center text-xs font-mono-tabular py-1 border-b border-white/5"
                    >
                      <span className="text-[#7D7A72]">{row.moveNumber}.</span>
                      <button
                        type="button"
                        onClick={() => onJumpToPly(row.wPly)}
                        className={`text-left px-2 py-1 rounded cursor-pointer flex items-center justify-between gap-1 ${
                          viewPly === row.wPly
                            ? 'bg-[#D4A359] text-[#111216] font-semibold'
                            : 'text-[#F4F1EA] hover:bg-white/8'
                        }`}
                      >
                        <span className="truncate">{row.white}</span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          {wTimeMs > 0 && (
                            <span
                              className={`text-[9px] ${
                                viewPly === row.wPly ? 'text-[#111216]/75' : 'text-[#7D7A72]'
                              }`}
                            >
                              {formatMoveDurationMs(wTimeMs)}
                            </span>
                          )}
                          {wBadge && (
                            <span
                              className={`text-[10px] font-bold ${
                                viewPly === row.wPly ? 'text-[#111216]' : wBadge.clsName
                              }`}
                            >
                              {wBadge.sym}
                            </span>
                          )}
                        </span>
                      </button>
                      {row.black ? (
                        <button
                          type="button"
                          onClick={() => onJumpToPly(row.bPly)}
                          className={`text-left px-2 py-1 rounded cursor-pointer flex items-center justify-between gap-1 ${
                            viewPly === row.bPly
                              ? 'bg-[#D4A359] text-[#111216] font-semibold'
                              : 'text-[#F4F1EA] hover:bg-white/8'
                          }`}
                        >
                          <span className="truncate">{row.black}</span>
                          <span className="inline-flex items-center gap-1 shrink-0">
                            {bTimeMs > 0 && (
                              <span
                                className={`text-[9px] ${
                                  viewPly === row.bPly ? 'text-[#111216]/75' : 'text-[#7D7A72]'
                                }`}
                              >
                                {formatMoveDurationMs(bTimeMs)}
                              </span>
                            )}
                            {bBadge && (
                              <span
                                className={`text-[10px] font-bold ${
                                  viewPly === row.bPly ? 'text-[#111216]' : bBadge.clsName
                                }`}
                              >
                                {bBadge.sym}
                              </span>
                            )}
                          </span>
                        </button>
                      ) : (
                        <span />
                      )}
                    </div>
                  );
                })
              )}
            </section>

            {/* Export / Share PGN & FEN */}
            <section className="pt-4 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#F4F1EA]">Export &amp; Share Game</h3>
                <span className="text-[11px] font-mono-tabular text-[#9C9990]">
                  {sanHistory.length} {sanHistory.length === 1 ? 'ply' : 'plies'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => copyText(currentPgn || '*', 'pgn')}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] text-xs font-semibold transition-colors cursor-pointer"
              >
                {copiedKey === 'pgn' ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>PGN Copied to Clipboard</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <span>Export PGN to Clipboard</span>
                  </>
                )}
              </button>

              <div className="rounded-lg bg-[#141720] border border-white/8 p-2.5">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-[#9C9990]">PGN Preview</span>
                  <button
                    type="button"
                    onClick={() => copyText(currentFen, 'fen')}
                    className="inline-flex items-center gap-1 text-[11px] text-[#D4A359] hover:text-[#E8C884] cursor-pointer"
                  >
                    {copiedKey === 'fen' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-400">FEN Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy FEN</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="text-[11px] font-mono-tabular text-[#C8C4BA] whitespace-pre-wrap break-words max-h-24 overflow-y-auto chess-scroll select-text leading-relaxed">
                  {currentPgn}
                </pre>
              </div>

              {copyError && <p className="text-[11px] text-amber-300">{copyError}</p>}

              <div className="space-y-2 pt-1">
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  rows={2}
                  placeholder="Paste a FEN string or PGN notation to load..."
                  className="w-full rounded-lg bg-[#161922] border border-white/10 px-3 py-2 text-xs font-mono-tabular text-[#F4F1EA] placeholder:text-[#6E6C66] focus:outline-none focus:border-[#D4A359]"
                />
                {importError && <p className="text-xs text-red-400">{importError}</p>}
                <button
                  type="button"
                  onClick={handleImport}
                  className="w-full py-2 rounded-lg bg-[#1E2230] hover:bg-[#282D3E] border border-white/10 text-xs font-medium text-[#F4F1EA] cursor-pointer"
                >
                  Load FEN / PGN Position
                </button>
              </div>
            </section>
          </>
        )}

        {/* TAB 3: POST-GAME ENGINE ANALYSIS */}
        {activeTab === 'review' && (
          <>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-[#F4F1EA]">Engine Game Review</h3>
                  <p className="text-[11px] text-[#9C9990]">
                    Centipawn-loss heuristic classification per move
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRunReview}
                  disabled={reviewLoading || sanHistory.length === 0}
                  className="px-3.5 py-2 rounded-lg bg-[#D4A359] hover:bg-[#E2B56E] disabled:opacity-40 text-[#111216] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  {reviewLoading ? 'Analyzing...' : 'Run Review'}
                </button>
              </div>

              {sanHistory.length === 0 && (
                <p className="text-xs text-[#9C9990] py-6 text-center">
                  Play at least one move to generate a move-by-move engine evaluation graph.
                </p>
              )}

              {reviewReport && (
                <div className="space-y-4">
                  {/* Accuracy summary */}
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10">
                    <div className="p-3 rounded-lg bg-[#161923] border border-white/8">
                      <div className="text-[11px] text-[#9C9990]">White Accuracy (Est.)</div>
                      <div className="mt-1 text-2xl font-mono-tabular font-semibold text-[#F4F1EA]">
                        {reviewReport.whiteAccuracy}%
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#161923] border border-white/8">
                      <div className="text-[11px] text-[#9C9990]">Black Accuracy (Est.)</div>
                      <div className="mt-1 text-2xl font-mono-tabular font-semibold text-[#F4F1EA]">
                        {reviewReport.blackAccuracy}%
                      </div>
                    </div>
                  </div>

                  {/* SVG Evaluation Graph */}
                  <div className="p-3 rounded-lg bg-[#141720] border border-white/8">
                    <div className="flex items-center justify-between text-[11px] text-[#9C9990] mb-2">
                      <span>Evaluation Advantage Curve</span>
                      <span className="font-mono-tabular">White + / Black -</span>
                    </div>
                    <svg viewBox="0 0 300 90" className="w-full h-24 overflow-visible">
                      <line x1="0" y1="45" x2="300" y2="45" stroke="rgba(255,255,255,0.16)" strokeDasharray="3 3" />
                      {reviewReport.moves.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="#D4A359"
                          strokeWidth="2"
                          points={reviewReport.moves
                            .map((m, idx) => {
                              const x = (idx / Math.max(1, reviewReport.moves.length - 1)) * 300;
                              const clamped = Math.max(-700, Math.min(700, m.evalAfterCp));
                              const y = 45 - (clamped / 700) * 40;
                              return `${x.toFixed(1)},${y.toFixed(1)}`;
                            })
                            .join(' ')}
                        />
                      )}
                      {reviewReport.moves.map((m, idx) => {
                        const x = (idx / Math.max(1, reviewReport.moves.length - 1)) * 300;
                        const clamped = Math.max(-700, Math.min(700, m.evalAfterCp));
                        const y = 45 - (clamped / 700) * 40;
                        const dotColor =
                          m.classification === 'Blunder'
                            ? '#EF4444'
                            : m.classification === 'Mistake'
                              ? '#FB923C'
                              : m.classification === 'Brilliant'
                                ? '#22D3EE'
                                : '#D4A359';
                        return (
                          <circle
                            key={m.ply}
                            cx={x}
                            cy={y}
                            r={viewPly === m.ply ? 4.2 : 2.4}
                            fill={dotColor}
                            className="cursor-pointer"
                            onClick={() => onJumpToPly(m.ply)}
                          />
                        );
                      })}
                    </svg>
                  </div>

                  {/* Classification tallies */}
                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono-tabular text-[#C8C4BA]">
                    <div>Best: {reviewReport.counts.w.Best + reviewReport.counts.b.Best}</div>
                    <div>Inacc: {reviewReport.counts.w.Inaccuracy + reviewReport.counts.b.Inaccuracy}</div>
                    <div className="text-red-400">
                      Blunders: {reviewReport.counts.w.Blunder + reviewReport.counts.b.Blunder}
                    </div>
                  </div>

                  <p className="text-xs text-[#B8B4A9] leading-relaxed">{reviewReport.summary}</p>

                  {/* Move-by-move breakdown */}
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    {reviewReport.moves.map((m) => (
                      <button
                        key={m.ply}
                        type="button"
                        onClick={() => onJumpToPly(m.ply)}
                        className={`w-full text-left px-2.5 py-2 rounded-md border transition-colors cursor-pointer ${
                          viewPly === m.ply
                            ? 'bg-[#D4A359]/18 border-[#D4A359]'
                            : 'bg-[#151822] border-white/6 hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono-tabular text-[#F4F1EA]">
                            {m.moveNumber}
                            {m.color === 'w' ? '.' : '...'} {m.san}
                          </span>
                          <span className={`text-[11px] font-medium ${CLASS_COLORS[m.classification]}`}>
                            {m.classification}
                          </span>
                        </div>
                        {(m.classification === 'Inaccuracy' ||
                          m.classification === 'Mistake' ||
                          m.classification === 'Blunder' ||
                          m.classification === 'Missed Win') && (
                          <div className="mt-1 text-[11px] text-[#9C9990] font-mono-tabular">
                            Best was <span className="text-emerald-400">{m.bestMoveSan}</span> (-
                            {(m.cpLoss / 100).toFixed(1)})
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* TAB 4: ACADEMY (DAILY PUZZLE LEADERBOARD, OPENING REPERTOIRE & TACTICS) */}
        {activeTab === 'academy' && (
          <>
            <AcademyTrainingTab
              activeSubTab={academySubTab}
              onSubTabChange={onAcademySubTabChange}
              dailyDateKey={dailyDateKey}
              dailyPuzzle={dailyPuzzle}
              isDailyPuzzleActive={isDailyPuzzleActive}
              dailyElapsedMs={dailyElapsedMs}
              dailyLeaderboard={dailyLeaderboard}
              myDailySolve={myDailySolve}
              localDailySolve={localDailySolve}
              submittingDailySolve={submittingDailySolve}
              authUser={authUser}
              isOnlineNetwork={isOnlineNetwork}
              onSignInGoogle={onSignInGoogle}
              onStartDailyPuzzle={onStartDailyPuzzle}
              onSubmitLocalDailyToCloud={onSubmitLocalDailyToCloud}
              repertoireLines={repertoireLines}
              activeOpening={activeOpening}
              openingStepIdx={openingStepIdx}
              openingStatus={openingStatus}
              openingFeedback={openingFeedback}
              openingMistakes={openingMistakes}
              masteredOpeningIds={masteredOpeningIds}
              onStartOpeningPractice={onStartOpeningPractice}
              onRestartOpeningPractice={onRestartOpeningPractice}
              onRequestHint={() => onRequestHintLevel(5)}
              puzzles={puzzles}
              activePuzzleId={activePuzzleId}
              solvedPuzzleIds={solvedPuzzleIds}
              puzzleRating={puzzleRating}
              puzzleStreak={puzzleStreak}
              onStartPuzzle={onStartPuzzle}
              savedGames={savedGames}
              onLoadSavedGame={onLoadSavedGame}
              onDeleteSavedGame={onDeleteSavedGame}
            />
            <AdCampaignBanner
              placement="academy_footer"
              entitlement={entitlement}
              onUpgradeClick={() => onTabChange('settings')}
            />
          </>
        )}

        {/* TAB 5: AUDIO & STUDIO SETTINGS */}
        {activeTab === 'settings' && (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-[#F4F1EA]">Sound Engine Mixer</h3>
                  <p className="text-[11px] text-[#9C9990]">
                    Control individual procedural audio channels
                  </p>
                </div>
                <span className="text-[11px] font-mono-tabular text-[#D4A359]">
                  {audioSettings.masterMuted ? 'MUTED' : 'ENABLED'}
                </span>
              </div>

              {/* Dedicated Sound Enabled Toggle (mutes all audio without altering volume sliders) */}
              <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#161923] border border-[#D4A359]/30">
                <div className="flex items-center gap-2.5 min-w-0">
                  {audioSettings.masterMuted ? (
                    <VolumeX className="w-4 h-4 text-[#9C9990] shrink-0" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#D4A359] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F4F1EA]">Sound Enabled</div>
                    <div className="text-[11px] text-[#9C9990] leading-snug">
                      Quickly silence all audio output without changing individual volumes
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!audioSettings.masterMuted}
                  aria-label="Sound Enabled"
                  onClick={() => {
                    const next = { ...audioSettings, masterMuted: !audioSettings.masterMuted };
                    onUpdateAudioSettings(next);
                    if (!next.masterMuted) soundEngine.playUiClick();
                  }}
                  className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                    !audioSettings.masterMuted ? 'bg-[#D4A359]' : 'bg-[#2A2E3B]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#101219] transition-transform ${
                      !audioSettings.masterMuted ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Dedicated Mute Move Sound Effects Switch (keeps UI clicks & game-end fanfares active) */}
              <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#161923] border border-white/10">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#F4F1EA]">
                      Mute Move Sound Effects
                    </span>
                    <span className="text-[10px] font-mono-tabular text-[#D4A359]">
                      {!audioSettings.moveSounds ? 'MUTED' : 'ACTIVE'}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#9C9990] leading-snug mt-0.5">
                    Silence move, capture &amp; check acoustics while keeping UI clicks and game-end fanfares active
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!audioSettings.moveSounds}
                  aria-label="Mute Move Sound Effects"
                  onClick={() => {
                    const next = { ...audioSettings, moveSounds: !audioSettings.moveSounds };
                    onUpdateAudioSettings(next);
                    if (!next.masterMuted && next.uiClicks) soundEngine.playUiClick();
                  }}
                  className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                    !audioSettings.moveSounds ? 'bg-[#D4A359]' : 'bg-[#2A2E3B]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#101219] transition-transform ${
                      !audioSettings.moveSounds ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Voice Audio Announcer (Android TTS & Web Speech) */}
              {(() => {
                const voicePct = Math.round(
                  Math.max(0, Math.min(1, audioSettings.voiceVolume ?? 0.92)) * 100
                );
                const voiceActive = Boolean(audioSettings.voiceEnabled);
                const voiceTestDisabled =
                  audioSettings.masterMuted || !voiceActive || voicePct === 0;
                return (
                  <div
                    className={`p-3 rounded-lg bg-[#161923] border border-[#D4A359]/30 space-y-2 transition-opacity ${
                      audioSettings.masterMuted ? 'opacity-45' : 'opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Mic
                          className={`w-4 h-4 shrink-0 ${
                            voiceActive ? 'text-[#D4A359]' : 'text-[#7D7A72]'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[#F4F1EA]">
                              Voice Audio Announcer
                            </span>
                            <span className="text-[10px] font-mono-tabular text-[#D4A359]">
                              {voiceActive ? 'ON' : 'OFF'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#9C9990] leading-snug">
                            Speak chess moves, checks, checkmates &amp; coach advice aloud
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={voiceActive}
                        aria-label="Toggle Voice Audio Announcer"
                        onClick={() => {
                          const next = { ...audioSettings, voiceEnabled: !voiceActive };
                          onUpdateAudioSettings(next);
                          if (next.voiceEnabled && !next.masterMuted) {
                            soundEngine.playVoiceTest();
                          }
                        }}
                        className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                          voiceActive ? 'bg-[#D4A359]' : 'bg-[#2A2E3B]'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#101219] transition-transform ${
                            voiceActive ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[#9C9990]">Voice Volume</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono-tabular text-[#D4A359] w-9 text-right">
                          {voicePct}%
                        </span>
                        <button
                          type="button"
                          disabled={voiceTestDisabled}
                          onClick={() => soundEngine.playVoiceTest()}
                          title="Test Voice Audio"
                          aria-label="Test Voice Audio"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E2230] hover:bg-[#2A3042] disabled:opacity-35 text-[11px] font-medium text-[#F4F1EA] border border-white/10 cursor-pointer"
                        >
                          <Play className="w-2.5 h-2.5 text-[#D4A359]" />
                          <span>Test Voice</span>
                        </button>
                      </div>
                    </div>

                    <div className="relative flex items-center h-5">
                      <div className="w-full h-1.5 rounded-full bg-[#242836] overflow-hidden pointer-events-none">
                        <div className="h-full bg-[#D4A359]" style={{ width: `${voicePct}%` }} />
                      </div>
                      <input
                        id="slider-voiceVolume"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={voicePct}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value) / 100;
                          onUpdateAudioSettings({
                            ...audioSettings,
                            voiceVolume: nextVal,
                            voiceEnabled: nextVal > 0 ? true : audioSettings.voiceEnabled,
                          });
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        aria-label="Voice Audio volume"
                      />
                      <span
                        className="pointer-events-none absolute w-3.5 h-3.5 rounded-full bg-[#F4F1EA] border-2 border-[#D4A359] shadow"
                        style={{ left: `calc(${voicePct}% - 7px)` }}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Master Volume Slider (preserved independently when Sound Enabled is toggled off) */}
              {(() => {
                const masterPct = Math.round(
                  Math.max(0, Math.min(1, audioSettings.masterVolume ?? 1)) * 100
                );
                return (
                  <div
                    className={`p-3 rounded-lg bg-[#161923] border border-white/10 space-y-1.5 transition-opacity ${
                      audioSettings.masterMuted ? 'opacity-45' : 'opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="slider-masterVolume"
                        className="text-xs font-medium text-[#F4F1EA]"
                      >
                        Master Volume
                      </label>
                      <span className="text-[11px] font-mono-tabular text-[#D4A359]">
                        {masterPct}%
                      </span>
                    </div>
                    <div className="relative flex items-center h-5">
                      <div className="w-full h-1.5 rounded-full bg-[#242836] overflow-hidden pointer-events-none">
                        <div
                          className="h-full bg-[#D4A359]"
                          style={{ width: `${masterPct}%` }}
                        />
                      </div>
                      <input
                        id="slider-masterVolume"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={masterPct}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value) / 100;
                          onUpdateAudioSettings({
                            ...audioSettings,
                            masterVolume: nextVal,
                          });
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        aria-label="Master Volume"
                      />
                      <span
                        className="pointer-events-none absolute w-3.5 h-3.5 rounded-full bg-[#F4F1EA] border-2 border-[#D4A359] shadow"
                        style={{ left: `calc(${masterPct}% - 7px)` }}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Dedicated Sound Effects Volume Slider (Piece Moves & Captures) */}
              {(() => {
                const sfxPct = Math.round(
                  Math.max(0, Math.min(1, audioSettings.soundEffectsVolume ?? 0.85)) * 100
                );
                const sfxDisabled =
                  audioSettings.masterMuted || !audioSettings.moveSounds || sfxPct === 0;
                return (
                  <div
                    className={`p-3 rounded-lg bg-[#161923] border border-[#D4A359]/25 space-y-2 transition-opacity ${
                      audioSettings.masterMuted ? 'opacity-45' : 'opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <label
                          htmlFor="slider-soundEffectsVolume"
                          className="text-xs font-semibold text-[#F4F1EA] block"
                        >
                          Sound Effects
                        </label>
                        <p className="text-[11px] text-[#9C9990] leading-snug">
                          Piece move &amp; capture volume, separate from master volume
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono-tabular text-[#D4A359] w-9 text-right">
                          {sfxPct}%
                        </span>
                        <button
                          type="button"
                          disabled={sfxDisabled}
                          onClick={() => soundEngine.playSoundEffectsTest()}
                          title="Test Sound Effects"
                          aria-label="Test Sound Effects"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E2230] hover:bg-[#2A3042] disabled:opacity-35 text-[11px] font-medium text-[#F4F1EA] border border-white/10 cursor-pointer"
                        >
                          <Play className="w-2.5 h-2.5 text-[#D4A359]" />
                          <span>Test</span>
                        </button>
                      </div>
                    </div>

                    <div className="relative flex items-center h-5">
                      <div className="w-full h-1.5 rounded-full bg-[#242836] overflow-hidden pointer-events-none">
                        <div
                          className="h-full bg-[#D4A359]"
                          style={{ width: `${sfxPct}%` }}
                        />
                      </div>
                      <input
                        id="slider-soundEffectsVolume"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={sfxPct}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value) / 100;
                          onUpdateAudioSettings({
                            ...audioSettings,
                            soundEffectsVolume: nextVal,
                            moveSounds: nextVal > 0 ? true : audioSettings.moveSounds,
                          });
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        aria-label="Sound Effects volume"
                      />
                      <span
                        className="pointer-events-none absolute w-3.5 h-3.5 rounded-full bg-[#F4F1EA] border-2 border-[#D4A359] shadow"
                        style={{ left: `calc(${sfxPct}% - 7px)` }}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Individual Move / Capture / Check Volume Sliders */}
              <div
                className={`pt-2 space-y-2.5 transition-opacity ${
                  audioSettings.masterMuted ? 'opacity-45' : 'opacity-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9C9990]">
                    Individual Effect Volumes
                  </span>
                  {!audioSettings.moveSounds && !audioSettings.masterMuted && (
                    <span className="text-[10px] text-amber-300">Move acoustics paused</span>
                  )}
                </div>

                {(
                  [
                    {
                      key: 'moveVolume',
                      label: 'Move Sound',
                      onTest: () => soundEngine.playMove(),
                    },
                    {
                      key: 'captureVolume',
                      label: 'Capture Sound',
                      onTest: () => soundEngine.playCapture(),
                    },
                    {
                      key: 'checkVolume',
                      label: 'Check Sound',
                      onTest: () => soundEngine.playCheck(),
                    },
                  ] as const
                ).map((item) => {
                  const pct = Math.round(Math.max(0, Math.min(1, audioSettings[item.key])) * 100);
                  const testDisabled = audioSettings.masterMuted || !audioSettings.moveSounds || pct === 0;
                  return (
                    <div
                      key={item.key}
                      className="p-3 rounded-lg bg-[#141720] border border-white/8 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`slider-${item.key}`}
                          className="text-xs font-medium text-[#F4F1EA]"
                        >
                          {item.label}
                        </label>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono-tabular text-[#D4A359] w-9 text-right">
                            {pct}%
                          </span>
                          <button
                            type="button"
                            disabled={testDisabled}
                            onClick={item.onTest}
                            title={`Test ${item.label}`}
                            aria-label={`Test ${item.label}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E2230] hover:bg-[#2A3042] disabled:opacity-35 text-[11px] font-medium text-[#F4F1EA] border border-white/10 cursor-pointer"
                          >
                            <Play className="w-2.5 h-2.5 text-[#D4A359]" />
                            <span>Test</span>
                          </button>
                        </div>
                      </div>

                      <div className="relative flex items-center h-5">
                        <div className="w-full h-1.5 rounded-full bg-[#242836] overflow-hidden pointer-events-none">
                          <div
                            className="h-full bg-[#D4A359]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <input
                          id={`slider-${item.key}`}
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={pct}
                          onChange={(e) => {
                            const nextVal = Number(e.target.value) / 100;
                            const next = {
                              ...audioSettings,
                              [item.key]: nextVal,
                              moveSounds: nextVal > 0 ? true : audioSettings.moveSounds,
                            };
                            onUpdateAudioSettings(next);
                          }}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          aria-label={`${item.label} volume`}
                        />
                        <span
                          className="pointer-events-none absolute w-3.5 h-3.5 rounded-full bg-[#F4F1EA] border-2 border-[#D4A359] shadow"
                          style={{ left: `calc(${pct}% - 7px)` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Granular Sound Effect Categories */}
              <div
                className={`space-y-2 pt-2 border-t border-white/8 transition-opacity ${
                  audioSettings.masterMuted ? 'opacity-45' : 'opacity-100'
                }`}
              >
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9C9990]">
                  Category Toggles
                </div>
                {(
                  [
                    {
                      key: 'uiClicks',
                      label: 'UI Clicks & Hints',
                      desc: 'Drawer clicks, piece selection, hint chimes, and alerts',
                      onTest: () => soundEngine.playUiClick(),
                    },
                    {
                      key: 'moveSounds',
                      label: 'Move & Capture Acoustics',
                      desc: 'Master toggle for wooden moves, captures, castling, and check',
                      onTest: () => soundEngine.playMove(),
                    },
                    {
                      key: 'gameEndFanfare',
                      label: 'Game-End Fanfare',
                      desc: 'Checkmate chords, draw tones, and pawn promotion',
                      onTest: () => soundEngine.playGameOver(true),
                    },
                  ] as const
                ).map((cat) => {
                  const enabled = audioSettings[cat.key];
                  return (
                    <div
                      key={cat.key}
                      className="p-3 rounded-lg bg-[#141720] border border-white/8 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-[#F4F1EA]">{cat.label}</div>
                        <div className="text-[11px] text-[#9C9990] leading-snug mt-0.5">
                          {cat.desc}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={audioSettings.masterMuted || !enabled}
                          onClick={cat.onTest}
                          title={`Preview ${cat.label}`}
                          aria-label={`Preview ${cat.label}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1C202C] hover:bg-[#262B3A] disabled:opacity-35 text-[11px] text-[#D6D2C9] cursor-pointer"
                        >
                          <Play className="w-2.5 h-2.5" />
                          <span>Test</span>
                        </button>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`Toggle ${cat.label}`}
                          onClick={() => {
                            const next = { ...audioSettings, [cat.key]: !enabled };
                            onUpdateAudioSettings(next);
                            if (next[cat.key] && !next.masterMuted) {
                              if (cat.key === 'uiClicks') soundEngine.playUiClick();
                              else if (cat.key === 'moveSounds') soundEngine.playMove();
                              else soundEngine.playGameOver(true);
                            }
                          }}
                          className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${
                            enabled ? 'bg-[#D4A359]' : 'bg-[#2A2E3B]'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#101219] transition-transform ${
                              enabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Board Finish, Coordinates & Camera Controls */}
            <section className="pt-4 border-t border-white/10 space-y-3">
              <h3 className="text-xs font-semibold text-[#F4F1EA]">
                Board Display, Coordinates &amp; Camera
              </h3>

              {/* Board Coordinate Markers Toggle */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-[#141720] border border-white/8 gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Hash className="w-4 h-4 text-[#D4A359] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#F4F1EA]">
                      Board Coordinates (A–H, 1–8)
                    </div>
                    <div className="text-[11px] text-[#9C9990] leading-snug">
                      Overlay algebraic rank and file markers on the board periphery
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showCoordinates}
                  aria-label="Toggle board coordinates"
                  onClick={onToggleShowCoordinates}
                  className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                    showCoordinates ? 'bg-[#D4A359]' : 'bg-[#2A2E3B]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#101219] transition-transform ${
                      showCoordinates ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Piece Movement Animation Toggle */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-[#141720] border border-white/8 gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Zap className="w-4 h-4 text-[#D4A359] shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-[#F4F1EA]">
                        Toggle Piece Movement Animation
                      </span>
                      <span className="text-[10px] font-mono-tabular text-[#D4A359]">
                        {animateMoves ? 'FLUID' : 'INSTANT'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#9C9990] leading-snug">
                      Choose fluid piece transitions or instant move placement for faster play
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={animateMoves}
                  aria-label="Toggle Piece Movement Animation"
                  onClick={onToggleAnimateMoves}
                  className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                    animateMoves ? 'bg-[#D4A359]' : 'bg-[#2A2E3B]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#101219] transition-transform ${
                      animateMoves ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Mobile & Portrait Board Size Control */}
              <div className="p-3 rounded-lg bg-[#141720] border border-white/8 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Maximize2 className="w-4 h-4 text-[#D4A359] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#F4F1EA]">
                        Board Size (Mobile &amp; Portrait)
                      </div>
                      <div className="text-[11px] text-[#9C9990] leading-snug">
                        Shrink board on vertical screens for comfortable one-hand play
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-mono-tabular font-semibold text-[#D4A359] shrink-0">
                    {Math.round(boardScale * 100)}%
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={65}
                    max={100}
                    step={5}
                    value={Math.round(boardScale * 100)}
                    onChange={(e) => onChangeBoardScale(Number(e.target.value) / 100)}
                    aria-label="Board Size percentage"
                    className="flex-1 accent-[#D4A359] cursor-pointer"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    {[0.75, 0.85, 1.0].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onChangeBoardScale(preset);
                        }}
                        className={`px-2 py-1 rounded text-[10px] font-mono-tabular border cursor-pointer ${
                          Math.abs(boardScale - preset) < 0.03
                            ? 'bg-[#D4A359]/22 border-[#D4A359] text-[#F4F1EA]'
                            : 'bg-[#101219] border-white/10 text-[#9C9990] hover:text-[#F4F1EA]'
                        }`}
                      >
                        {Math.round(preset * 100)}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {BOARD_THEMES.map((t) => {
                  const active = theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onChangeTheme(t.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#D4A359]/16 border-[#D4A359]'
                          : 'bg-[#141720] border-white/8 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-5 h-5 rounded overflow-hidden grid grid-cols-2 border border-white/20 shrink-0">
                          <span style={{ backgroundColor: t.swatchLight }} />
                          <span style={{ backgroundColor: t.swatchDark }} />
                        </div>
                        <span className="text-xs font-medium text-[#F4F1EA] truncate">
                          {t.label}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onToggleCameraLock}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs border transition-colors cursor-pointer ${
                  cameraLocked
                    ? 'bg-[#D4A359]/15 border-[#D4A359]/60 text-[#F4F1EA]'
                    : 'bg-[#141720] border-white/8 text-[#B8B4A9] hover:text-[#F4F1EA]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {cameraLocked ? (
                    <Lock className="w-3.5 h-3.5 text-[#D4A359]" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5" />
                  )}
                  <span>Lock 3D Camera Orbit</span>
                </span>
                <span className="font-mono-tabular text-[11px]">
                  {cameraLocked ? 'LOCKED' : 'FREE'}
                </span>
              </button>
            </section>

            <MonetizationPanel
              entitlement={entitlement}
              onUpdateEntitlement={onUpdateEntitlement}
            />
          </>
        )}
      </div>
    </aside>
  );
}
