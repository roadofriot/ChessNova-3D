import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import {
  Lightbulb,
  Undo2,
  Redo2,
  Camera,
  Lock,
  Unlock,
  Volume2,
  VolumeX,
  Plus,
  Minus,
  BookOpen,
  BarChart3,
  Puzzle,
  Sparkles,
  ChevronDown,
  Flag,
  Handshake,
  RotateCcw,
  Box,
  Grid2X2,
  ArrowRight,
  X,
  SlidersHorizontal,
  Globe,
  Copy,
  Check,
  Flame,
  GraduationCap,
  Trophy,
  Clock,
  Pause,
  Play,
  Hand,
  MessageSquare,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BOARD_THEMES,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_GAME_CONFIG,
  DIFFICULTY_PROFILES,
  TIME_CONTROLS,
  normalizeDifficultyId,
  shouldAutoTapClock,
  type AudioSettings,
  type BoardThemeId,
  type CameraPreset,
  type ChessPuzzle,
  type CoachMessage,
  type DailyPuzzleSolveDoc,
  type EngineAnalysisResult,
  type GameConfig,
  type GameOverState,
  type GameReviewReport,
  type LocalDailySolveRecord,
  type MatchChatMessage,
  type OnlineMatchDoc,
  type OpeningRepertoireLine,
  type PlayerProfile,
  type ProgressiveHint,
  type SavedGameRecord,
  type TimeoutSummary,
  type ViewDimension,
  type VisualArrow,
} from './types/chess';
import { ChessScene3D, type BoardVisualState } from './chess3d/ChessScene3D';
import { Board2D } from './components/Board2D';
import { TitleOverlay } from './components/TitleOverlay';
import { GameOverModal, NewGameModal, PromotionModal } from './components/GameModals';
import {
  InspectorDrawer,
  type AcademySubTab,
  type DrawerTab,
  type OnlineSubView,
} from './components/InspectorDrawer';
import { StudioActionBar } from './components/StudioActionBar';
import { ChessPieceSVG } from './components/ChessPieceSVG';
import { engineClient } from './engine/engineClient';
import {
  answerCoachQuestion,
  buildProgressiveHint,
  computeThreatOverlay,
  formatEvalScore,
} from './engine/tacticsAnalyzer';
import { detectOpening } from './data/openings';
import { OPENING_REPERTOIRE } from './data/openingRepertoire';
import { normalizeSolvedDateKeys } from './utils/puzzleStreak';
import { computeMovePacingSummary, formatMoveDurationMs } from './utils/moveTiming';
import {
  CURATED_PUZZLES,
  formatSolveDuration,
  getDailyPuzzleForDate,
  getPuzzleDifficulty,
  getUtcDateKey,
} from './data/puzzles';
import { formatChessMoveSpeech, soundEngine } from './audio/soundEngine';
import {
  DEFAULT_ENTITLEMENT_STATE,
  type EntitlementState,
} from './platform/entitlements';
import {
  computeLocalMatchSummary,
  loadLocalPlayerIdentity,
  saveLocalPlayerIdentity,
  type LocalPlayerIdentity,
} from './platform/localProfile';
import { trackEvent } from './platform/telemetry';
import {
  auth,
  refreshAuthUser,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signOutGoogle,
  signUpWithEmail,
} from './firebase/client';
import {
  abortWaitingMatch,
  createOnlineMatch,
  ensurePlayerProfile,
  finishOnlineMatch,
  joinOnlineMatch,
  loadPrivateAccountPrefs,
  sendMatchMessage,
  settleFinishedMatchForPlayer,
  submitOnlineMove,
  subscribeToLeaderboard,
  subscribeToMatch,
  subscribeToMatchMessages,
  subscribeToMyMatches,
  subscribeToOpenMatches,
  subscribeToPlayerProfile,
  syncPrivateAccountPrefs,
  touchPlayerPresence,
  updateDrawOffer,
  updatePlayerProfileInfo,
} from './firebase/multiplayerService';
import {
  submitDailyPuzzleSolve,
  subscribeToDailyPuzzleLeaderboard,
} from './firebase/dailyPuzzleService';

const STORAGE_ACTIVE_KEY = 'chessnova3d_active_v1';
const STORAGE_HISTORY_KEY = 'chessnova3d_history_v1';
const STORAGE_PREFS_KEY = 'chessnova3d_prefs_v1';
const STORAGE_ENTITLEMENT_KEY = 'chessnova3d_entitlement_v1';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const CAMERA_CYCLE: CameraPreset[] = ['white', 'cinematic', 'top', 'black', 'side'];

interface PersistedPrefs {
  theme: BoardThemeId;
  viewDim: ViewDimension;
  cameraLocked: boolean;
  showCoordinates: boolean;
  animateMoves: boolean;
  boardScale: number;
  muted?: boolean;
  audioSettings: AudioSettings;
  puzzleRating: number;
  puzzleStreak: number;
  solvedPuzzleIds: string[];
  puzzleSolvedDates: string[];
  masteredOpeningIds: string[];
  dailySolves: Record<string, LocalDailySolveRecord>;
}

interface PersistedActiveGame {
  startFen: string;
  sanHistory: string[];
  moveTimesMs?: number[];
  config: GameConfig;
  clocks: { w: number; b: number };
  theme: BoardThemeId;
  viewDim: ViewDimension;
  showCoordinates?: boolean;
}

const VALID_THEMES: BoardThemeId[] = ['walnut', 'marble', 'obsidian', 'crystal'];

function safeCreateChess(fen?: string): Chess {
  try {
    return new Chess(fen && fen.trim() ? fen : START_FEN);
  } catch {
    return new Chess();
  }
}

function getDefaultBoardScale(): number {
  if (typeof window !== 'undefined' && window.innerWidth < 640 && window.innerHeight > window.innerWidth) {
    return 0.86;
  }
  return 1.0;
}

function clampBoardScale(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0.65, Math.min(1.0, Math.round(value * 100) / 100))
    : fallback;
}

function normalizeTheme(value: unknown): BoardThemeId {
  return typeof value === 'string' && VALID_THEMES.includes(value as BoardThemeId)
    ? (value as BoardThemeId)
    : 'walnut';
}

function normalizeViewDim(value: unknown): ViewDimension {
  return value === '2d' ? '2d' : '3d';
}

function clampUnit(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : fallback;
}

function loadPrefs(): PersistedPrefs {
  const defaultBoardScale = getDefaultBoardScale();
  try {
    const raw = localStorage.getItem(STORAGE_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedPrefs>;
      const savedAudio = parsed.audioSettings;
      const audioSettings: AudioSettings = {
        masterMuted:
          typeof savedAudio?.masterMuted === 'boolean'
            ? savedAudio.masterMuted
            : Boolean(parsed.muted),
        masterVolume: clampUnit(
          savedAudio?.masterVolume,
          DEFAULT_AUDIO_SETTINGS.masterVolume
        ),
        soundEffectsVolume: clampUnit(
          savedAudio?.soundEffectsVolume,
          DEFAULT_AUDIO_SETTINGS.soundEffectsVolume
        ),
        uiClicks:
          typeof savedAudio?.uiClicks === 'boolean'
            ? savedAudio.uiClicks
            : DEFAULT_AUDIO_SETTINGS.uiClicks,
        moveSounds:
          typeof savedAudio?.moveSounds === 'boolean'
            ? savedAudio.moveSounds
            : DEFAULT_AUDIO_SETTINGS.moveSounds,
        gameEndFanfare:
          typeof savedAudio?.gameEndFanfare === 'boolean'
            ? savedAudio.gameEndFanfare
            : DEFAULT_AUDIO_SETTINGS.gameEndFanfare,
        voiceEnabled:
          typeof savedAudio?.voiceEnabled === 'boolean'
            ? savedAudio.voiceEnabled
            : DEFAULT_AUDIO_SETTINGS.voiceEnabled,
        voiceVolume: clampUnit(
          savedAudio?.voiceVolume,
          DEFAULT_AUDIO_SETTINGS.voiceVolume
        ),
        moveVolume: clampUnit(savedAudio?.moveVolume, DEFAULT_AUDIO_SETTINGS.moveVolume),
        captureVolume: clampUnit(savedAudio?.captureVolume, DEFAULT_AUDIO_SETTINGS.captureVolume),
        checkVolume: clampUnit(savedAudio?.checkVolume, DEFAULT_AUDIO_SETTINGS.checkVolume),
      };
      const dailySolves =
        parsed.dailySolves && typeof parsed.dailySolves === 'object' ? parsed.dailySolves : {};
      const puzzleSolvedDates = normalizeSolvedDateKeys([
        ...(Array.isArray(parsed.puzzleSolvedDates) ? parsed.puzzleSolvedDates : []),
        ...Object.keys(dailySolves),
      ]);
      return {
        theme: normalizeTheme(parsed.theme),
        viewDim: normalizeViewDim(parsed.viewDim),
        cameraLocked: Boolean(parsed.cameraLocked),
        showCoordinates:
          typeof parsed.showCoordinates === 'boolean' ? parsed.showCoordinates : true,
        animateMoves: typeof parsed.animateMoves === 'boolean' ? parsed.animateMoves : true,
        boardScale: clampBoardScale(parsed.boardScale, defaultBoardScale),
        muted: audioSettings.masterMuted,
        audioSettings,
        puzzleRating: parsed.puzzleRating ?? 1000,
        puzzleStreak: parsed.puzzleStreak ?? 0,
        solvedPuzzleIds: Array.isArray(parsed.solvedPuzzleIds) ? parsed.solvedPuzzleIds : [],
        puzzleSolvedDates,
        masteredOpeningIds: Array.isArray(parsed.masteredOpeningIds)
          ? parsed.masteredOpeningIds
          : [],
        dailySolves,
      };
    }
  } catch {
    // ignore storage failures
  }
  return {
    theme: 'walnut',
    viewDim: '3d',
    cameraLocked: false,
    showCoordinates: true,
    animateMoves: true,
    boardScale: defaultBoardScale,
    muted: false,
    audioSettings: { ...DEFAULT_AUDIO_SETTINGS },
    puzzleRating: 1000,
    puzzleStreak: 0,
    solvedPuzzleIds: [],
    puzzleSolvedDates: [],
    masteredOpeningIds: [],
    dailySolves: {},
  };
}

function loadSavedHistory(): SavedGameRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
    if (raw) return JSON.parse(raw) as SavedGameRecord[];
  } catch {
    // ignore
  }
  return [];
}

function loadSavedActiveGame(): PersistedActiveGame | null {
  try {
    const raw = localStorage.getItem(STORAGE_ACTIVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedActiveGame>;
      if (
        parsed &&
        Array.isArray(parsed.sanHistory) &&
        parsed.config &&
        parsed.config.mode !== 'online' &&
        parsed.config.mode !== 'opening' &&
        parsed.config.mode !== 'puzzle' &&
        parsed.startFen
      ) {
        return {
          startFen: parsed.startFen,
          sanHistory: parsed.sanHistory,
          moveTimesMs: Array.isArray(parsed.moveTimesMs) ? parsed.moveTimesMs : [],
          config: {
            ...parsed.config,
            difficulty: normalizeDifficultyId(parsed.config.difficulty),
            botWhiteDifficulty: parsed.config.botWhiteDifficulty
              ? normalizeDifficultyId(parsed.config.botWhiteDifficulty)
              : undefined,
            botBlackDifficulty: parsed.config.botBlackDifficulty
              ? normalizeDifficultyId(parsed.config.botBlackDifficulty)
              : undefined,
            touchClockMode:
              typeof parsed.config.touchClockMode === 'boolean'
                ? parsed.config.touchClockMode
                : true,
            autoPunchBotClock: parsed.config.botClockPolicyV2
              ? typeof parsed.config.autoPunchBotClock === 'boolean'
                ? parsed.config.autoPunchBotClock
                : true
              : true,
            botClockPolicyV2: true,
          },
          clocks: parsed.clocks ?? { w: 300, b: 300 },
          theme: normalizeTheme(parsed.theme),
          viewDim: normalizeViewDim(parsed.viewDim),
          showCoordinates:
            typeof parsed.showCoordinates === 'boolean' ? parsed.showCoordinates : undefined,
        };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function loadSavedEntitlement(): EntitlementState {
  try {
    const raw = localStorage.getItem(STORAGE_ENTITLEMENT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<EntitlementState>;
      const tier =
        parsed.tier === 'pro' || parsed.tier === 'enterprise' ? parsed.tier : 'free';
      const adsConsent =
        parsed.adsConsent === 'personalized' || parsed.adsConsent === 'non-personalized'
          ? parsed.adsConsent
          : 'unset';
      return {
        tier,
        status: parsed.status === 'trialing' || parsed.status === 'expired' ? parsed.status : 'active',
        billingSource: parsed.billingSource ?? 'open-source',
        adsConsent,
        adsPreviewEnabled:
          typeof parsed.adsPreviewEnabled === 'boolean' ? parsed.adsPreviewEnabled : true,
        updatedAtIso: parsed.updatedAtIso ?? DEFAULT_ENTITLEMENT_STATE.updatedAtIso,
      };
    }
  } catch {
    // ignore storage failures
  }
  return { ...DEFAULT_ENTITLEMENT_STATE };
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.ceil(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function computeCapturedAndMaterial(fen: string): {
  capturedByWhite: PieceSymbol[];
  capturedByBlack: PieceSymbol[];
  materialDiff: number;
} {
  const startCounts: Record<PieceSymbol, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const wNow: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const bNow: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

  const chess = safeCreateChess(fen);
  let wMat = 0;
  let bMat = 0;
  chess.board().forEach((row) =>
    row.forEach((cell) => {
      if (!cell) return;
      if (cell.color === 'w') {
        wNow[cell.type]++;
        wMat += PIECE_VALUES[cell.type];
      } else {
        bNow[cell.type]++;
        bMat += PIECE_VALUES[cell.type];
      }
    })
  );

  const order: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];

  for (const t of order) {
    const missingB = Math.max(0, startCounts[t] - bNow[t]);
    const missingW = Math.max(0, startCounts[t] - wNow[t]);
    for (let i = 0; i < missingB; i++) capturedByWhite.push(t);
    for (let i = 0; i < missingW; i++) capturedByBlack.push(t);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    materialDiff: wMat - bMat,
  };
}

function findKingSquareInCheck(chess: Chess): Square | null {
  if (!chess.isCheck()) return null;
  const turn = chess.turn();
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === turn) {
        return cell.square;
      }
    }
  }
  return null;
}

export default function App() {
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [savedActiveSnapshot] = useState<PersistedActiveGame | null>(() => loadSavedActiveGame());

  // Shell & Visual State (restored from localStorage for exact visual continuity)
  const [phase, setPhase] = useState<'title' | 'playing'>(() =>
    savedActiveSnapshot ? 'playing' : 'title'
  );
  const [viewDim, setViewDim] = useState<ViewDimension>(
    savedActiveSnapshot?.viewDim ?? initialPrefs.viewDim
  );
  const [theme, setTheme] = useState<BoardThemeId>(
    savedActiveSnapshot?.theme ?? initialPrefs.theme
  );
  const [showCoordinates, setShowCoordinates] = useState<boolean>(
    savedActiveSnapshot?.showCoordinates ?? initialPrefs.showCoordinates
  );
  const [animateMoves, setAnimateMoves] = useState<boolean>(initialPrefs.animateMoves);
  const [boardScale, setBoardScale] = useState<number>(() => initialPrefs.boardScale);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(initialPrefs.audioSettings);
  const [entitlement, setEntitlement] = useState<EntitlementState>(() => loadSavedEntitlement());
  const [controlsOpen, setControlsOpen] = useState<boolean>(false);
  const [showGestureTip, setShowGestureTip] = useState<boolean>(false);
  const [cameraPresetIdx, setCameraPresetIdx] = useState<number>(0);
  const [cameraLocked, setCameraLocked] = useState<boolean>(initialPrefs.cameraLocked);
  const [board2dFlipped, setBoard2dFlipped] = useState<boolean>(
    () =>
      Boolean(
        savedActiveSnapshot?.config.mode === 'ai' &&
          savedActiveSnapshot?.config.playerColor === 'b'
      )
  );

  // Modals & On-Demand Drawer
  const [setupOpen, setSetupOpen] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('coach');
  const [onlineSubView, setOnlineSubView] = useState<OnlineSubView>('play');
  const [academySubTab, setAcademySubTab] = useState<AcademySubTab>('daily');
  const [localIdentity, setLocalIdentity] = useState<LocalPlayerIdentity>(() =>
    loadLocalPlayerIdentity()
  );
  const [showGameOverModal, setShowGameOverModal] = useState<boolean>(false);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: Color;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<'resign' | 'draw' | null>(null);

  // Core Game State (hydrated from active session if browser reloaded mid-game)
  const [config, setConfig] = useState<GameConfig>(
    () => savedActiveSnapshot?.config ?? { ...DEFAULT_GAME_CONFIG }
  );
  const [startFen, setStartFen] = useState<string>(
    () => savedActiveSnapshot?.startFen ?? START_FEN
  );
  const [sanHistory, setSanHistory] = useState<string[]>(
    () => savedActiveSnapshot?.sanHistory ?? []
  );
  const [moveTimesMs, setMoveTimesMs] = useState<number[]>(
    () => savedActiveSnapshot?.moveTimesMs ?? []
  );
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [redoTimeStack, setRedoTimeStack] = useState<number[]>([]);
  const [viewPly, setViewPly] = useState<number>(
    () => savedActiveSnapshot?.sanHistory.length ?? 0
  );
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [lastMoveAnim, setLastMoveAnim] = useState<BoardVisualState['lastMoveAnimation']>(null);
  const [gameOver, setGameOver] = useState<GameOverState | null>(null);
  const [aiThinking, setAiThinking] = useState<boolean>(false);
  const [botPaused, setBotPaused] = useState<boolean>(false);

  // Clocks & Touch-to-Pass Chess Clock state
  const [clocks, setClocks] = useState<{ w: number; b: number }>(
    () => savedActiveSnapshot?.clocks ?? { w: 300, b: 300 }
  );
  const clocksRef = useRef<{ w: number; b: number }>(clocks);
  clocksRef.current = clocks;
  const [awaitingClockPunch, setAwaitingClockPunch] = useState<Color | null>(null);
  const [turnElapsedSec, setTurnElapsedSec] = useState<number>(0);
  const [timeoutBanner, setTimeoutBanner] = useState<TimeoutSummary | null>(null);
  const [verifiedRefreshTick, setVerifiedRefreshTick] = useState<number>(0);

  // Engine Analysis, Progressive Hints & Coach
  const [engineAnalysis, setEngineAnalysis] = useState<EngineAnalysisResult | null>(null);
  const [analyzingPosition, setAnalyzingPosition] = useState<boolean>(false);
  const [progressiveHint, setProgressiveHint] = useState<ProgressiveHint | null>(null);
  const [showThreatMap, setShowThreatMap] = useState<boolean>(false);
  const [showThreatArrow, setShowThreatArrow] = useState<boolean>(false);
  const [showCandidateArrows, setShowCandidateArrows] = useState<boolean>(false);
  const [coachMessages, setCoachMessages] = useState<CoachMessage[]>([]);
  const [reviewReport, setReviewReport] = useState<GameReviewReport | null>(null);
  const [reviewLoading, setReviewLoading] = useState<boolean>(false);

  // Puzzles, Daily Challenge & Local Persistence
  const dailyDateKey = useMemo(() => getUtcDateKey(), []);
  const dailyPuzzle = useMemo(() => getDailyPuzzleForDate(dailyDateKey), [dailyDateKey]);
  const [activePuzzle, setActivePuzzle] = useState<ChessPuzzle | null>(null);
  const [puzzleStepIdx, setPuzzleStepIdx] = useState<number>(0);
  const [puzzleStatus, setPuzzleStatus] = useState<'solving' | 'wrong' | 'solved'>('solving');
  const [isDailyPuzzleActive, setIsDailyPuzzleActive] = useState<boolean>(false);
  const [dailyElapsedMs, setDailyElapsedMs] = useState<number>(0);
  const [dailyMistakes, setDailyMistakes] = useState<number>(0);
  const [dailyLeaderboard, setDailyLeaderboard] = useState<DailyPuzzleSolveDoc[]>([]);
  const [localDailySolves, setLocalDailySolves] = useState<Record<string, LocalDailySolveRecord>>(
    initialPrefs.dailySolves
  );
  const [submittingDailySolve, setSubmittingDailySolve] = useState<boolean>(false);
  const [puzzleRating, setPuzzleRating] = useState<number>(initialPrefs.puzzleRating);
  const [puzzleStreak, setPuzzleStreak] = useState<number>(initialPrefs.puzzleStreak);
  const [solvedPuzzleIds, setSolvedPuzzleIds] = useState<string[]>(initialPrefs.solvedPuzzleIds);
  const [puzzleSolvedDates, setPuzzleSolvedDates] = useState<string[]>(
    initialPrefs.puzzleSolvedDates
  );
  const [savedGames, setSavedGames] = useState<SavedGameRecord[]>(() => loadSavedHistory());
  const localSummary = useMemo(() => computeLocalMatchSummary(savedGames), [savedGames]);

  // Opening Repertoire Practice State
  const [activeOpening, setActiveOpening] = useState<OpeningRepertoireLine | null>(null);
  const [openingStepIdx, setOpeningStepIdx] = useState<number>(0);
  const [openingStatus, setOpeningStatus] = useState<'ready' | 'correct' | 'wrong' | 'completed'>(
    'ready'
  );
  const [openingFeedback, setOpeningFeedback] = useState<string>('');
  const [openingMistakes, setOpeningMistakes] = useState<number>(0);
  const [masteredOpeningIds, setMasteredOpeningIds] = useState<string[]>(
    initialPrefs.masteredOpeningIds
  );

  // Online / Offline Connectivity, Google Auth, Rankings & Real-Time Multiplayer
  const [isOnlineNetwork, setIsOnlineNetwork] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [playerProfile, setPlayerProfile] = useState<PlayerProfile | null>(null);
  const [leaderboard, setLeaderboard] = useState<PlayerProfile[]>([]);
  const [openMatches, setOpenMatches] = useState<OnlineMatchDoc[]>([]);
  const [myOnlineMatches, setMyOnlineMatches] = useState<OnlineMatchDoc[]>([]);
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [activeOnlineMatch, setActiveOnlineMatch] = useState<OnlineMatchDoc | null>(null);
  const [onlineMovePending, setOnlineMovePending] = useState<boolean>(false);
  const [copiedRoomCode, setCopiedRoomCode] = useState<boolean>(false);
  const [matchMessages, setMatchMessages] = useState<MatchChatMessage[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const lastSeenMessageCountRef = useRef<number>(0);

  // Isolated 3D WebGL refs
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ChessScene3D | null>(null);
  const onSquareClickRef = useRef<(sq: Square) => void>(() => {});
  const onBackgroundDoubleTapRef = useRef<() => void>(() => {});
  const gestureTipShownRef = useRef<boolean>(false);
  const lastMicroStripTapRef = useRef<number>(0);
  const aiTurnTokenRef = useRef<number>(0);
  const analysisTokenRef = useRef<number>(0);
  const dailyStartMsRef = useRef<number | null>(null);
  const openingReplyTimerRef = useRef<number | null>(null);
  const openingTokenRef = useRef<number>(0);
  const autoSyncedDailyKeyRef = useRef<string | null>(null);
  const visualPrefsRef = useRef({ theme, viewDim, showCoordinates });
  const cloudPrefsLoadedRef = useRef<boolean>(false);
  const settlingMatchIdsRef = useRef<Set<string>>(new Set());
  const lastSyncedOnlineMatchIdRef = useRef<string | null>(null);
  const lastSyncedOnlineMoveCountRef = useRef<number>(-1);
  const onlineGameOverShownRef = useRef<string | null>(null);
  const turnStartMsRef = useRef<number>(performance.now());
  const matchStartMsRef = useRef<number>(performance.now());
  const lastTickSecondRef = useRef<number>(-1);
  const lastOnlineClocksRef = useRef<{ w: number; b: number } | null>(null);

  useEffect(() => {
    visualPrefsRef.current = { theme, viewDim, showCoordinates };
  }, [theme, viewDim, showCoordinates]);

  // Track browser online / offline status for seamless dual-mode operation
  useEffect(() => {
    const goOnline = () => setIsOnlineNetwork(true);
    const goOffline = () => setIsOnlineNetwork(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Unlock WebAudio / speech context on first user gesture (required by Android WebView)
  useEffect(() => {
    const unlock = () => {
      soundEngine.unlock();
      window.removeEventListener('click', unlock);
      window.removeEventListener('touchstart', unlock);
    };
    window.addEventListener('click', unlock, { once: true });
    window.addEventListener('touchstart', unlock, { once: true });
    return () => {
      window.removeEventListener('click', unlock);
      window.removeEventListener('touchstart', unlock);
    };
  }, []);

  // Firebase Auth listener (Google / Gmail & Email)
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthLoading(false);
    });
    return () => {
      unsubAuth();
    };
  }, []);

  // Real-Time Firestore Subscriptions (strictly gated on emailVerified to prevent permission crashes)
  const verifiedUid = authUser?.emailVerified ? authUser.uid : null;
  useEffect(() => {
    if (!authUser || !verifiedUid) {
      setPlayerProfile(null);
      setLeaderboard([]);
      setOpenMatches([]);
      setMyOnlineMatches([]);
      cloudPrefsLoadedRef.current = false;
      return;
    }

    let cancelled = false;
    let unsubProfile: (() => void) | null = null;
    let unsubLeaderboard: (() => void) | null = null;
    let unsubOpen: (() => void) | null = null;
    let unsubMyMatches: (() => void) | null = null;

    (async () => {
      try {
        await ensurePlayerProfile(authUser, visualPrefsRef.current);
        if (cancelled) return;
        const cloudPrefs = await loadPrivateAccountPrefs(verifiedUid);
        if (!cancelled && cloudPrefs && !savedActiveSnapshot) {
          setTheme(normalizeTheme(cloudPrefs.preferredTheme));
          setViewDim(normalizeViewDim(cloudPrefs.preferredViewDim));
          setShowCoordinates(cloudPrefs.showCoordinates);
        }
        cloudPrefsLoadedRef.current = true;
      } catch (err) {
        console.warn('Failed to bootstrap player profile:', err);
      }

      if (cancelled) return;
      unsubProfile = subscribeToPlayerProfile(verifiedUid, (prof) => {
        setPlayerProfile(prof);
      });
      unsubLeaderboard = subscribeToLeaderboard((players) => {
        setLeaderboard(players);
      });
      unsubOpen = subscribeToOpenMatches((matches) => {
        setOpenMatches(matches);
      });
      unsubMyMatches = subscribeToMyMatches(verifiedUid, (matches) => {
        setMyOnlineMatches(matches);
      });
    })();

    return () => {
      cancelled = true;
      unsubProfile?.();
      unsubLeaderboard?.();
      unsubOpen?.();
      unsubMyMatches?.();
    };
  }, [authUser, verifiedUid, savedActiveSnapshot, verifiedRefreshTick]);

  // Live online presence heartbeat (keeps player visible in "Players Online Now")
  useEffect(() => {
    if (!verifiedUid || !isOnlineNetwork) return;
    touchPlayerPresence(verifiedUid).catch(() => {});
    const hb = window.setInterval(() => {
      touchPlayerPresence(verifiedUid).catch(() => {});
    }, 60_000);
    return () => window.clearInterval(hb);
  }, [verifiedUid, isOnlineNetwork]);

  // Sync visual prefs to cloud account when signed in, verified & online
  useEffect(() => {
    if (!authUser || !verifiedUid || !cloudPrefsLoadedRef.current || !isOnlineNetwork) return;
    syncPrivateAccountPrefs(verifiedUid, authUser.email ?? '', {
      theme,
      viewDim,
      showCoordinates,
    }).catch(() => {
      // ignore transient offline sync failures; localStorage always holds local truth
    });
  }, [authUser, verifiedUid, isOnlineNetwork, theme, viewDim, showCoordinates]);

  // Atomic ELO & W/L/D self-settlement for any finished online matches
  useEffect(() => {
    if (!playerProfile || !isOnlineNetwork) return;
    const unsettled = myOnlineMatches.find((m) => {
      if (m.status !== 'finished' || m.winner === '') return false;
      if (settlingMatchIdsRef.current.has(m.matchId)) return false;
      const isWhite = m.whiteUid === playerProfile.uid;
      const isBlack = m.blackUid === playerProfile.uid;
      return (isWhite && !m.whiteSettled) || (isBlack && !m.blackSettled);
    });
    if (!unsettled) return;

    settlingMatchIdsRef.current.add(unsettled.matchId);
    settleFinishedMatchForPlayer(unsettled, playerProfile).catch((err) => {
      console.error('Match settlement failed:', err);
      settlingMatchIdsRef.current.delete(unsettled.matchId);
    });
  }, [myOnlineMatches, playerProfile, isOnlineNetwork]);

  // Real-Time Ranked Match Chat subscription
  const activeMatchStatus = activeOnlineMatch?.status ?? null;
  useEffect(() => {
    if (
      !activeMatchId ||
      !verifiedUid ||
      (activeMatchStatus !== 'active' && activeMatchStatus !== 'finished')
    ) {
      setMatchMessages([]);
      setUnreadChatCount(0);
      lastSeenMessageCountRef.current = 0;
      return;
    }

    const unsub = subscribeToMatchMessages(activeMatchId, verifiedUid, (msgs) => {
      setMatchMessages(msgs);
      if (drawerOpen && drawerTab === 'online') {
        lastSeenMessageCountRef.current = msgs.length;
        setUnreadChatCount(0);
      } else {
        const delta = Math.max(0, msgs.length - lastSeenMessageCountRef.current);
        if (delta > 0) {
          const newest = msgs[msgs.length - 1];
          if (newest && newest.senderUid !== verifiedUid) {
            setUnreadChatCount((prev) => prev + delta);
          }
          lastSeenMessageCountRef.current = msgs.length;
        }
      }
    });

    return () => {
      unsub();
    };
  }, [activeMatchId, activeMatchStatus, verifiedUid, drawerOpen, drawerTab]);

  useEffect(() => {
    if (drawerOpen && drawerTab === 'online') {
      setUnreadChatCount(0);
      lastSeenMessageCountRef.current = matchMessages.length;
    }
  }, [drawerOpen, drawerTab, matchMessages.length]);

  // Subscribe to currently active online match document
  useEffect(() => {
    if (!activeMatchId || !verifiedUid) {
      setActiveOnlineMatch(null);
      return;
    }
    return subscribeToMatch(activeMatchId, (match) => {
      setActiveOnlineMatch(match);
    });
  }, [activeMatchId, verifiedUid]);

  // Subscribe to today's Daily Tactical Puzzle persistent fastest-solve leaderboard
  useEffect(() => {
    if (!verifiedUid) {
      setDailyLeaderboard([]);
      return;
    }
    return subscribeToDailyPuzzleLeaderboard(dailyDateKey, (entries) => {
      setDailyLeaderboard(entries);
    });
  }, [verifiedUid, dailyDateKey]);

  const myDailySolve = useMemo(() => {
    if (!authUser) return null;
    return dailyLeaderboard.find((entry) => entry.uid === authUser.uid) ?? null;
  }, [dailyLeaderboard, authUser]);

  const localDailySolve = localDailySolves[dailyDateKey] ?? null;

  const isOfficialDailyRun =
    config.mode === 'puzzle' &&
    isDailyPuzzleActive &&
    !myDailySolve &&
    !localDailySolve;

  const handleSubmitLocalDailyToCloud = useCallback(async () => {
    if (
      !authUser ||
      !playerProfile ||
      !localDailySolve ||
      myDailySolve ||
      !isOnlineNetwork ||
      submittingDailySolve
    ) {
      return;
    }
    setSubmittingDailySolve(true);
    try {
      await submitDailyPuzzleSolve({
        profile: playerProfile,
        dateKey: localDailySolve.dateKey,
        puzzleId: localDailySolve.puzzleId,
        solveTimeMs: localDailySolve.solveTimeMs,
        mistakes: localDailySolve.mistakes,
      });
      setLocalDailySolves((prev) => ({
        ...prev,
        [localDailySolve.dateKey]: { ...localDailySolve, syncedToCloud: true },
      }));
    } catch (err) {
      console.error('Failed to publish daily puzzle solve:', err);
    } finally {
      setSubmittingDailySolve(false);
    }
  }, [
    authUser,
    playerProfile,
    localDailySolve,
    myDailySolve,
    isOnlineNetwork,
    submittingDailySolve,
  ]);

  // Auto-sync an offline/signed-out Daily Puzzle solve once the player signs in
  useEffect(() => {
    if (
      !authUser ||
      !playerProfile ||
      !localDailySolve ||
      myDailySolve ||
      !isOnlineNetwork ||
      submittingDailySolve
    ) {
      return;
    }
    const syncKey = `${dailyDateKey}_${authUser.uid}`;
    if (autoSyncedDailyKeyRef.current === syncKey) return;
    autoSyncedDailyKeyRef.current = syncKey;
    handleSubmitLocalDailyToCloud();
  }, [
    authUser,
    playerProfile,
    localDailySolve,
    myDailySolve,
    isOnlineNetwork,
    submittingDailySolve,
    dailyDateKey,
    handleSubmitLocalDailyToCloud,
  ]);

  // Live stopwatch for today's official Daily Puzzle attempt
  useEffect(() => {
    if (
      phase !== 'playing' ||
      config.mode !== 'puzzle' ||
      !isDailyPuzzleActive ||
      puzzleStatus === 'solved' ||
      myDailySolve ||
      localDailySolve
    ) {
      return;
    }
    if (dailyStartMsRef.current === null) {
      dailyStartMsRef.current = performance.now();
    }
    const interval = window.setInterval(() => {
      if (dailyStartMsRef.current !== null) {
        setDailyElapsedMs(Math.max(0, performance.now() - dailyStartMsRef.current));
      }
    }, 80);
    return () => window.clearInterval(interval);
  }, [
    phase,
    config.mode,
    isDailyPuzzleActive,
    puzzleStatus,
    myDailySolve,
    localDailySolve,
  ]);

  // Sync granular audio settings to procedural sound engine
  useEffect(() => {
    soundEngine.setSettings(audioSettings);
  }, [audioSettings]);

  // Persist enterprise entitlement & ad consent preferences offline
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ENTITLEMENT_KEY, JSON.stringify(entitlement));
    } catch {
      // ignore
    }
  }, [entitlement]);

  // Persist visual environment & user prefs offline
  useEffect(() => {
    try {
      const prefs: PersistedPrefs = {
        theme,
        viewDim,
        cameraLocked,
        showCoordinates,
        animateMoves,
        boardScale,
        muted: audioSettings.masterMuted,
        audioSettings,
        puzzleRating,
        puzzleStreak,
        solvedPuzzleIds,
        puzzleSolvedDates,
        masteredOpeningIds,
        dailySolves: localDailySolves,
      };
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [
    theme,
    viewDim,
    cameraLocked,
    showCoordinates,
    animateMoves,
    boardScale,
    audioSettings,
    puzzleRating,
    puzzleStreak,
    solvedPuzzleIds,
    puzzleSolvedDates,
    masteredOpeningIds,
    localDailySolves,
  ]);

  const allPuzzleSolvedDates = useMemo(
    () =>
      normalizeSolvedDateKeys([
        ...puzzleSolvedDates,
        ...Object.keys(localDailySolves),
        ...(myDailySolve ? [dailyDateKey] : []),
      ]),
    [puzzleSolvedDates, localDailySolves, myDailySolve, dailyDateKey]
  );

  // Reconstruct live chess.js position at `viewPly` (never throws on malformed saved SAN/FEN)
  const { displayedChess, displayedFen, lastMoveSquares, isViewingHistory, liveChess } = useMemo(() => {
    const live = safeCreateChess(startFen);
    let lastM: Move | null = null;
    for (let i = 0; i < sanHistory.length; i++) {
      try {
        const m = live.move(sanHistory[i]);
        if (i === viewPly - 1) lastM = m;
      } catch {
        break;
      }
    }

    const isHist = viewPly < sanHistory.length;
    if (!isHist) {
      return {
        displayedChess: live,
        displayedFen: live.fen(),
        lastMoveSquares: lastM ? { from: lastM.from, to: lastM.to } : null,
        isViewingHistory: false,
        liveChess: live,
      };
    }

    const hist = safeCreateChess(startFen);
    let histLast: Move | null = null;
    for (let i = 0; i < viewPly; i++) {
      try {
        histLast = hist.move(sanHistory[i]);
      } catch {
        break;
      }
    }
    return {
      displayedChess: hist,
      displayedFen: hist.fen(),
      lastMoveSquares: histLast ? { from: histLast.from, to: histLast.to } : null,
      isViewingHistory: true,
      liveChess: live,
    };
  }, [startFen, sanHistory, viewPly]);

  const myOnlineColor: Color | null = useMemo(() => {
    if (config.mode !== 'online' || !activeOnlineMatch || !authUser) return null;
    if (activeOnlineMatch.whiteUid === authUser.uid) return 'w';
    if (activeOnlineMatch.blackUid === authUser.uid) return 'b';
    return null;
  }, [config.mode, activeOnlineMatch, authUser]);

  const isLiveOnlineMatch =
    config.mode === 'online' &&
    Boolean(activeOnlineMatch) &&
    activeOnlineMatch?.status !== 'finished';

  // Apply authoritative Firestore match updates into live board state
  useEffect(() => {
    if (config.mode !== 'online' || !activeOnlineMatch) return;

    if (activeOnlineMatch.status === 'aborted') {
      setActiveMatchId(null);
      setActiveOnlineMatch(null);
      return;
    }

    const probe = new Chess();
    if (activeOnlineMatch.pgn.trim()) {
      try {
        probe.loadPgn(activeOnlineMatch.pgn);
      } catch {
        try {
          if (activeOnlineMatch.fen) probe.load(activeOnlineMatch.fen);
        } catch {
          // keep default start position
        }
      }
    } else if (activeOnlineMatch.fen && activeOnlineMatch.fen !== START_FEN) {
      try {
        probe.load(activeOnlineMatch.fen);
      } catch {
        // keep default start position
      }
    }

    const nextHistory = probe.history();
    const matchChanged = lastSyncedOnlineMatchIdRef.current !== activeOnlineMatch.matchId;

    if (matchChanged) {
      lastSyncedOnlineMatchIdRef.current = activeOnlineMatch.matchId;
      lastSyncedOnlineMoveCountRef.current = activeOnlineMatch.moveCount;
      turnStartMsRef.current = performance.now();
      lastOnlineClocksRef.current = {
        w: activeOnlineMatch.whiteClockSec,
        b: activeOnlineMatch.blackClockSec,
      };
      setStartFen(START_FEN);
      setSanHistory(nextHistory);
      setMoveTimesMs(new Array(nextHistory.length).fill(0));
      setViewPly(nextHistory.length);
      setRedoStack([]);
      setRedoTimeStack([]);
      setSelectedSquare(null);
      setProgressiveHint(null);
      setLastMoveAnim(null);
      setConfirmAction(null);
      setClocks({
        w: activeOnlineMatch.whiteClockSec,
        b: activeOnlineMatch.blackClockSec,
      });

      const mySide: Color =
        authUser && activeOnlineMatch.blackUid === authUser.uid ? 'b' : 'w';
      sceneRef.current?.setCameraPreset(mySide === 'b' ? 'black' : 'white');
      setBoard2dFlipped(mySide === 'b');
    } else if (activeOnlineMatch.moveCount !== lastSyncedOnlineMoveCountRef.current) {
      const prevCount = Math.max(0, lastSyncedOnlineMoveCountRef.current);
      const deltaMoves = Math.max(0, activeOnlineMatch.moveCount - prevCount);
      lastSyncedOnlineMoveCountRef.current = activeOnlineMatch.moveCount;
      const nowMs = performance.now();
      const wallElapsedMs = Math.max(20, Math.round(nowMs - turnStartMsRef.current));
      turnStartMsRef.current = nowMs;

      const verboseMoves = probe.history({ verbose: true });
      const lastM = verboseMoves[verboseMoves.length - 1];

      // Derive move duration from authoritative clock delta when timed, else wall elapsed time
      let recordedMoveMs = wallElapsedMs;
      if (deltaMoves === 1 && lastM && activeOnlineMatch.initialSeconds > 0 && lastOnlineClocksRef.current) {
        const prevClock =
          lastM.color === 'w' ? lastOnlineClocksRef.current.w : lastOnlineClocksRef.current.b;
        const nextClock =
          lastM.color === 'w' ? activeOnlineMatch.whiteClockSec : activeOnlineMatch.blackClockSec;
        const clockDeltaSec = prevClock + activeOnlineMatch.incrementSeconds - nextClock;
        if (clockDeltaSec > 0.02) {
          recordedMoveMs = Math.round(clockDeltaSec * 1000);
        }
      }
      lastOnlineClocksRef.current = {
        w: activeOnlineMatch.whiteClockSec,
        b: activeOnlineMatch.blackClockSec,
      };

      setSanHistory(nextHistory);
      setMoveTimesMs((prev) => {
        if (nextHistory.length === 0) return [];
        const next = prev.slice(0, nextHistory.length);
        while (next.length < nextHistory.length - 1) next.push(0);
        if (next.length < nextHistory.length) next.push(recordedMoveMs);
        else next[next.length - 1] = recordedMoveMs;
        return next;
      });
      setViewPly(nextHistory.length);
      setSelectedSquare(null);
      setConfirmAction(null);
      setClocks({
        w: activeOnlineMatch.whiteClockSec,
        b: activeOnlineMatch.blackClockSec,
      });
      if (lastM) {
        let castleRook: { from: Square; to: Square } | undefined;
        if (lastM.san === 'O-O') {
          castleRook = lastM.color === 'w' ? { from: 'h1', to: 'f1' } : { from: 'h8', to: 'f8' };
        } else if (lastM.san === 'O-O-O') {
          castleRook = lastM.color === 'w' ? { from: 'a1', to: 'd1' } : { from: 'a8', to: 'd8' };
        }
        setLastMoveAnim({
          from: lastM.from,
          to: lastM.to,
          capturedColor: lastM.captured ? (lastM.color === 'w' ? 'b' : 'w') : undefined,
          capturedType: lastM.captured,
          castleRook,
          isPromotion: Boolean(lastM.promotion),
        });

        if (probe.isCheck()) soundEngine.playCheck();
        else if (lastM.promotion) soundEngine.playPromotion();
        else if (castleRook) soundEngine.playCastle();
        else if (lastM.captured) soundEngine.playCapture();
        else soundEngine.playMove();
      }
    } else if (activeOnlineMatch.status === 'waiting') {
      setClocks({
        w: activeOnlineMatch.initialSeconds,
        b: activeOnlineMatch.initialSeconds,
      });
    }

    if (activeOnlineMatch.status === 'finished' && activeOnlineMatch.winner !== '') {
      const over: GameOverState = {
        winner: activeOnlineMatch.winner,
        resultCode: activeOnlineMatch.resultCode === '*' ? '1/2-1/2' : activeOnlineMatch.resultCode,
        reason: activeOnlineMatch.endReason || 'Match Concluded',
      };
      setGameOver(over);
      if (onlineGameOverShownRef.current !== activeOnlineMatch.matchId) {
        onlineGameOverShownRef.current = activeOnlineMatch.matchId;
        setShowGameOverModal(true);
        const mySide =
          authUser && activeOnlineMatch.blackUid === authUser.uid
            ? 'b'
            : authUser && activeOnlineMatch.whiteUid === authUser.uid
              ? 'w'
              : null;
        soundEngine.playGameOver(mySide ? activeOnlineMatch.winner === mySide : false);
      }
    } else {
      setGameOver(null);
    }
  }, [config.mode, activeOnlineMatch, authUser]);

  const activeTimeControl = useMemo(
    () => TIME_CONTROLS.find((t) => t.id === config.timeControlId) ?? TIME_CONTROLS[0],
    [config.timeControlId]
  );

  const opening = useMemo(() => {
    if (startFen !== START_FEN) return null;
    return detectOpening(sanHistory);
  }, [startFen, sanHistory]);

  // Standard formatted PGN string with metadata headers for clean clipboard sharing
  const formattedPgn = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
    const activeDiffProfile = DIFFICULTY_PROFILES[normalizeDifficultyId(config.difficulty)];
    const engineLabel = `ChessNova Engine (${activeDiffProfile.label} ${activeDiffProfile.elo})`;
    const whiteName =
      config.mode === 'online' && activeOnlineMatch
        ? activeOnlineMatch.whiteName
        : config.mode === 'ai'
          ? config.playerColor === 'w'
            ? playerProfile?.displayName || 'Player'
            : engineLabel
          : 'White';
    const blackName =
      config.mode === 'online' && activeOnlineMatch
        ? activeOnlineMatch.blackName
        : config.mode === 'ai'
          ? config.playerColor === 'b'
            ? playerProfile?.displayName || 'Player'
            : engineLabel
          : 'Black';
    const resultCode = gameOver?.resultCode ?? '*';

    const headers: string[] = [
      `[Event "${
        config.mode === 'online'
          ? 'ChessNova 3D Ranked Online'
          : config.mode === 'opening' && activeOpening
            ? `Opening Repertoire - ${activeOpening.name}: ${activeOpening.variation}`
            : config.mode === 'puzzle' && activePuzzle
              ? `${isDailyPuzzleActive ? 'Daily Tactical Puzzle' : 'Tactical Puzzle'} - ${activePuzzle.title}`
              : 'ChessNova 3D Match'
      }"]`,
      '[Site "ChessNova 3D"]',
      `[Date "${today}"]`,
      `[White "${whiteName}"]`,
      `[Black "${blackName}"]`,
      `[Result "${resultCode}"]`,
    ];
    if (opening) {
      headers.push(`[ECO "${opening.eco}"]`);
      headers.push(`[Opening "${opening.name}"]`);
    }
    if (startFen !== START_FEN) {
      headers.push('[SetUp "1"]');
      headers.push(`[FEN "${startFen}"]`);
    }

    const rawMoves = liveChess.pgn({ maxWidth: 0, newline: ' ' }).trim();
    // Strip any auto-generated headers from chess.js if custom FEN was passed
    const movetextOnly = rawMoves
      .replace(/\[[^\]]+\]\s*/g, '')
      .trim();

    const body = movetextOnly
      ? movetextOnly.endsWith(resultCode)
        ? movetextOnly
        : `${movetextOnly} ${resultCode}`
      : resultCode;

    return `${headers.join('\n')}\n\n${body}`;
  }, [config, activeOnlineMatch, activeOpening, isDailyPuzzleActive, playerProfile, gameOver, activePuzzle, opening, startFen, liveChess]);

  const { capturedByWhite, capturedByBlack, materialDiff } = useMemo(
    () => computeCapturedAndMaterial(displayedFen),
    [displayedFen]
  );

  const checkSquare = useMemo(() => findKingSquareInCheck(displayedChess), [displayedChess]);

  const threatOverlay = useMemo(
    () => computeThreatOverlay(displayedFen, displayedChess.turn()),
    [displayedFen, displayedChess]
  );

  // Legal destinations for currently selected square
  const { legalTargets, captureTargets } = useMemo(() => {
    if (!selectedSquare || isViewingHistory || gameOver) {
      return { legalTargets: [] as Square[], captureTargets: [] as Square[] };
    }
    const moves = displayedChess.moves({ square: selectedSquare, verbose: true });
    const quiet: Square[] = [];
    const caps: Square[] = [];
    for (const m of moves) {
      if (m.captured) caps.push(m.to);
      else quiet.push(m.to);
    }
    return { legalTargets: quiet, captureTargets: caps };
  }, [selectedSquare, displayedChess, isViewingHistory, gameOver]);

  // Compute active visual arrows & ghost piece for 3D and 2D boards
  const visualArrows = useMemo<VisualArrow[]>(() => {
    const arr: VisualArrow[] = [];
    if (progressiveHint && progressiveHint.level >= 5) {
      arr.push({ from: progressiveHint.from, to: progressiveHint.to, kind: 'best' });
    } else if (showCandidateArrows && engineAnalysis) {
      if (engineAnalysis.lines[0]) {
        arr.push({ from: engineAnalysis.lines[0].from, to: engineAnalysis.lines[0].to, kind: 'best' });
      }
      if (engineAnalysis.lines[1]) {
        arr.push({
          from: engineAnalysis.lines[1].from,
          to: engineAnalysis.lines[1].to,
          kind: 'candidate',
        });
      }
    }
    if (showThreatArrow && engineAnalysis?.opponentThreat) {
      arr.push({
        from: engineAnalysis.opponentThreat.from,
        to: engineAnalysis.opponentThreat.to,
        kind: 'threat',
      });
    }
    return arr;
  }, [progressiveHint, showCandidateArrows, showThreatArrow, engineAnalysis]);

  const ghostPiece = useMemo(() => {
    if (!progressiveHint || progressiveHint.level < 5) return null;
    return {
      square: progressiveHint.to,
      type: progressiveHint.pieceType,
      color: progressiveHint.pieceColor,
    };
  }, [progressiveHint]);

  // Save finished game to offline localStorage history
  const recordFinishedGame = useCallback(
    (over: GameOverState, movesArr: string[], finalFen: string, pgnText: string) => {
      if (config.mode === 'puzzle' || config.mode === 'opening') return;
      const openEntry = startFen === START_FEN ? detectOpening(movesArr) : null;
      const rec: SavedGameRecord = {
        id: `game-${Date.now()}`,
        dateIso: new Date().toISOString(),
        mode: config.mode,
        difficulty: config.mode === 'ai' ? config.difficulty : undefined,
        playerColor: config.playerColor,
        result: over.resultCode,
        reason: over.reason,
        openingName: openEntry?.name ?? 'Custom Position',
        movesCount: movesArr.length,
        pgn: pgnText,
        fen: finalFen,
        moveTimesMs,
      };
      trackEvent('match_completed', {
        mode: config.mode,
        result: over.resultCode,
        moves: movesArr.length,
      });
      setSavedGames((prev) => {
        const next = [rec, ...prev].slice(0, 25);
        try {
          localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [config, startFen, moveTimesMs]
  );

  const clockWholeW = Math.floor(clocks.w);
  const clockWholeB = Math.floor(clocks.b);

  // Auto-save ongoing offline match + visual environment (View Dimension, Board Theme & Coordinates)
  useEffect(() => {
    if (
      phase !== 'playing' ||
      config.mode === 'puzzle' ||
      config.mode === 'online' ||
      config.mode === 'opening'
    ) {
      return;
    }
    if (gameOver) {
      try {
        localStorage.removeItem(STORAGE_ACTIVE_KEY);
      } catch {
        // ignore
      }
      return;
    }
    const snap: PersistedActiveGame = {
      startFen,
      sanHistory,
      moveTimesMs,
      config,
      clocks: clocksRef.current,
      theme,
      viewDim,
      showCoordinates,
    };
    try {
      localStorage.setItem(STORAGE_ACTIVE_KEY, JSON.stringify(snap));
    } catch {
      // ignore
    }
  }, [
    phase,
    config,
    startFen,
    sanHistory,
    moveTimesMs,
    clockWholeW,
    clockWholeB,
    theme,
    viewDim,
    showCoordinates,
    gameOver,
  ]);

  // Check game termination rules via chess.js
  const evaluateGameEnd = useCallback(
    (chess: Chess, updatedHistory: string[]): GameOverState | null => {
      if (chess.isCheckmate()) {
        const winner: Color = chess.turn() === 'w' ? 'b' : 'w';
        const over: GameOverState = {
          winner,
          resultCode: winner === 'w' ? '1-0' : '0-1',
          reason: 'Checkmate',
        };
        soundEngine.playGameOver(config.mode !== 'ai' || winner === config.playerColor);
        recordFinishedGame(over, updatedHistory, chess.fen(), chess.pgn());
        return over;
      }
      if (chess.isStalemate()) {
        const over: GameOverState = { winner: 'draw', resultCode: '1/2-1/2', reason: 'Stalemate' };
        soundEngine.playGameOver(false);
        recordFinishedGame(over, updatedHistory, chess.fen(), chess.pgn());
        return over;
      }
      if (chess.isThreefoldRepetition()) {
        const over: GameOverState = {
          winner: 'draw',
          resultCode: '1/2-1/2',
          reason: 'Threefold Repetition',
        };
        soundEngine.playGameOver(false);
        recordFinishedGame(over, updatedHistory, chess.fen(), chess.pgn());
        return over;
      }
      if (chess.isInsufficientMaterial()) {
        const over: GameOverState = {
          winner: 'draw',
          resultCode: '1/2-1/2',
          reason: 'Insufficient Material',
        };
        soundEngine.playGameOver(false);
        recordFinishedGame(over, updatedHistory, chess.fen(), chess.pgn());
        return over;
      }
      if (chess.isDraw()) {
        const over: GameOverState = {
          winner: 'draw',
          resultCode: '1/2-1/2',
          reason: '50-Move Rule Draw',
        };
        soundEngine.playGameOver(false);
        recordFinishedGame(over, updatedHistory, chess.fen(), chess.pgn());
        return over;
      }
      return null;
    },
    [config.mode, config.playerColor, recordFinishedGame]
  );

  // Apply a validated chess move (from human click, promotion, puzzle reply, online submit, or AI worker)
  const commitMove = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol) => {
      // Authoritative Firestore submission for online multiplayer matches
      if (config.mode === 'online') {
        if (!activeOnlineMatch || activeOnlineMatch.status !== 'active' || onlineMovePending) {
          return false;
        }
        setSelectedSquare(null);
        setOnlineMovePending(true);
        submitOnlineMove({
          match: activeOnlineMatch,
          from,
          to,
          promotion,
          whiteClockSec: clocksRef.current.w,
          blackClockSec: clocksRef.current.b,
        })
          .then((ok) => {
            if (!ok) soundEngine.playIllegal();
          })
          .catch(() => {
            soundEngine.playIllegal();
          })
          .finally(() => {
            setOnlineMovePending(false);
          });
        return true;
      }

      const nextChess = safeCreateChess(startFen);
      for (const s of sanHistory) {
        try {
          nextChess.move(s);
        } catch {
          break;
        }
      }

      let applied: Move | null = null;
      try {
        applied = nextChess.move({ from, to, promotion });
      } catch {
        applied = null;
      }
      if (!applied) {
        soundEngine.playIllegal();
        return false;
      }

      // Compute castling rook coordinates for synchronized 3D animation
      let castleRook: { from: Square; to: Square } | undefined;
      if (applied.san === 'O-O') {
        castleRook = applied.color === 'w' ? { from: 'h1', to: 'f1' } : { from: 'h8', to: 'f8' };
      } else if (applied.san === 'O-O-O') {
        castleRook = applied.color === 'w' ? { from: 'a1', to: 'd1' } : { from: 'a8', to: 'd8' };
      }

      setLastMoveAnim({
        from: applied.from,
        to: applied.to,
        capturedColor: applied.captured ? (applied.color === 'w' ? 'b' : 'w') : undefined,
        capturedType: applied.captured,
        castleRook,
        isPromotion: Boolean(applied.promotion),
      });

      // Audio feedback
      if (nextChess.isCheck()) soundEngine.playCheck();
      else if (applied.promotion) soundEngine.playPromotion();
      else if (castleRook) soundEngine.playCastle();
      else if (applied.captured) soundEngine.playCapture();
      else soundEngine.playMove();

      // Voice move announcement (Android native TTS / Web Speech fallback)
      if (audioSettings.voiceEnabled && !audioSettings.masterMuted) {
        const speech = formatChessMoveSpeech(applied.san, applied.color, {
          isCheck: nextChess.isCheck(),
          isCheckmate: nextChess.isCheckmate(),
        });
        soundEngine.speak(speech);
      }

      // Touch Clock vs Auto Clock handling for Fischer increment & turn handoff
      const isTouchClockMatch =
        Boolean(config.touchClockMode) &&
        activeTimeControl.initialSeconds > 0 &&
        (config.mode === 'local' || config.mode === 'ai' || config.mode === 'bot');

      if (isTouchClockMatch && !nextChess.isGameOver()) {
        if (shouldAutoTapClock(config, applied.color)) {
          soundEngine.playClockPunch();
          setAwaitingClockPunch(null);
          if (activeTimeControl.incrementSeconds > 0) {
            setClocks((prev) => ({
              ...prev,
              [applied!.color]: prev[applied!.color] + activeTimeControl.incrementSeconds,
            }));
          }
        } else {
          // Hold increment & show pulsing Tap button until mover's clock is punched
          setAwaitingClockPunch(applied.color);
        }
      } else {
        setAwaitingClockPunch(null);
        if (activeTimeControl.initialSeconds > 0 && activeTimeControl.incrementSeconds > 0) {
          setClocks((prev) => ({
            ...prev,
            [applied!.color]: prev[applied!.color] + activeTimeControl.incrementSeconds,
          }));
        }
      }

      const nowMs = performance.now();
      const moveDurationMs = Math.max(20, Math.round(nowMs - turnStartMsRef.current));
      turnStartMsRef.current = nowMs;
      lastTickSecondRef.current = -1;
      setTurnElapsedSec(0);

      const nextHistory = [...sanHistory, applied.san];
      setSanHistory(nextHistory);
      setMoveTimesMs((prev) => [...prev, moveDurationMs]);
      setRedoStack([]);
      setRedoTimeStack([]);
      setViewPly(nextHistory.length);
      setSelectedSquare(null);
      setProgressiveHint(null);
      setConfirmAction(null);

      // Opening Repertoire Practice validation & automated optimal book replies
      if (config.mode === 'opening' && activeOpening) {
        const expectedStep = activeOpening.steps[openingStepIdx];
        if (!expectedStep) return true;

        if (applied.san === expectedStep.san) {
          const nextIdx = openingStepIdx + 1;
          if (nextIdx >= activeOpening.steps.length) {
            setOpeningStepIdx(nextIdx);
            setOpeningStatus('completed');
            setOpeningFeedback(`Line mastered! ${expectedStep.note}`);
            soundEngine.playGameOver(true);
            setMasteredOpeningIds((prev) =>
              prev.includes(activeOpening.id) ? prev : [...prev, activeOpening.id]
            );
          } else {
            setOpeningStatus('correct');
            setOpeningFeedback(expectedStep.note);
            setOpeningStepIdx(nextIdx);

            const oppStep = activeOpening.steps[nextIdx];
            const token = ++openingTokenRef.current;
            if (openingReplyTimerRef.current !== null) {
              window.clearTimeout(openingReplyTimerRef.current);
            }
            openingReplyTimerRef.current = window.setTimeout(() => {
              if (token !== openingTokenRef.current) return;
              const afterReply = safeCreateChess(startFen);
              for (const s of nextHistory) {
                try {
                  afterReply.move(s);
                } catch {
                  break;
                }
              }
              let replyMove: Move | null = null;
              try {
                replyMove = afterReply.move(oppStep.san);
              } catch {
                replyMove = null;
              }
              if (!replyMove) return;

              let replyCastle: { from: Square; to: Square } | undefined;
              if (replyMove.san === 'O-O') {
                replyCastle =
                  replyMove.color === 'w'
                    ? { from: 'h1', to: 'f1' }
                    : { from: 'h8', to: 'f8' };
              } else if (replyMove.san === 'O-O-O') {
                replyCastle =
                  replyMove.color === 'w'
                    ? { from: 'a1', to: 'd1' }
                    : { from: 'a8', to: 'd8' };
              }

              if (afterReply.isCheck()) soundEngine.playCheck();
              else if (replyCastle) soundEngine.playCastle();
              else if (replyMove.captured) soundEngine.playCapture();
              else soundEngine.playMove();

              setLastMoveAnim({
                from: replyMove.from,
                to: replyMove.to,
                capturedColor: replyMove.captured
                  ? replyMove.color === 'w'
                    ? 'b'
                    : 'w'
                  : undefined,
                capturedType: replyMove.captured,
                castleRook: replyCastle,
              });

              const updatedHistory = [...nextHistory, replyMove.san];
              setSanHistory(updatedHistory);
              setViewPly(updatedHistory.length);

              const afterOppIdx = nextIdx + 1;
              setOpeningStepIdx(afterOppIdx);
              if (afterOppIdx >= activeOpening.steps.length) {
                setOpeningStatus('completed');
                setOpeningFeedback(`Line mastered! ${oppStep.note}`);
                soundEngine.playGameOver(true);
                setMasteredOpeningIds((prev) =>
                  prev.includes(activeOpening.id) ? prev : [...prev, activeOpening.id]
                );
              } else {
                setOpeningStatus('ready');
                setOpeningFeedback(oppStep.note);
              }
            }, 460);
          }
        } else {
          // Off-book move: revert cleanly and guide player back onto theory
          setOpeningMistakes((m) => m + 1);
          setOpeningStatus('wrong');
          setOpeningFeedback(
            `Off-book response (${applied.san}). Find the optimal repertoire move or tap Hint.`
          );
          soundEngine.playIllegal();
          const token = ++openingTokenRef.current;
          if (openingReplyTimerRef.current !== null) {
            window.clearTimeout(openingReplyTimerRef.current);
          }
          openingReplyTimerRef.current = window.setTimeout(() => {
            if (token !== openingTokenRef.current) return;
            setSanHistory(sanHistory);
            setViewPly(sanHistory.length);
            setLastMoveAnim(null);
          }, 460);
        }
        return true;
      }

      // Puzzle & Daily Tactical Challenge validation flow
      if (config.mode === 'puzzle' && activePuzzle) {
        const expectedUci = activePuzzle.solutionUci[puzzleStepIdx];
        const playedUci = `${applied.from}${applied.to}${applied.promotion ?? ''}`;
        if (playedUci === expectedUci || nextChess.isCheckmate()) {
          const nextIdx = puzzleStepIdx + 1;
          if (nextIdx >= activePuzzle.solutionUci.length || nextChess.isCheckmate()) {
            setPuzzleStatus('solved');
            soundEngine.playGameOver(true);
            setPuzzleStreak((s) => s + 1);
            setPuzzleSolvedDates((prev) =>
              prev.includes(dailyDateKey) ? prev : [...prev, dailyDateKey]
            );
            if (!solvedPuzzleIds.includes(activePuzzle.id)) {
              setSolvedPuzzleIds((prev) => [...prev, activePuzzle.id]);
              setPuzzleRating((r) => r + 18);
            }

            // Record official Daily Puzzle solve time once per UTC day
            if (isDailyPuzzleActive && !myDailySolve && !localDailySolve) {
              const finalMs = Math.max(
                200,
                Math.round(performance.now() - (dailyStartMsRef.current ?? performance.now()))
              );
              setDailyElapsedMs(finalMs);
              const record: LocalDailySolveRecord = {
                dateKey: dailyDateKey,
                puzzleId: activePuzzle.id,
                solveTimeMs: finalMs,
                mistakes: dailyMistakes,
                syncedToCloud: false,
              };
              setLocalDailySolves((prev) => ({ ...prev, [dailyDateKey]: record }));

              if (authUser && playerProfile && isOnlineNetwork) {
                setSubmittingDailySolve(true);
                submitDailyPuzzleSolve({
                  profile: playerProfile,
                  dateKey: dailyDateKey,
                  puzzleId: activePuzzle.id,
                  solveTimeMs: finalMs,
                  mistakes: dailyMistakes,
                })
                  .then(() => {
                    setLocalDailySolves((prev) => ({
                      ...prev,
                      [dailyDateKey]: { ...record, syncedToCloud: true },
                    }));
                  })
                  .catch((err) => {
                    console.error('Failed to submit daily puzzle leaderboard time:', err);
                  })
                  .finally(() => {
                    setSubmittingDailySolve(false);
                  });
              }
            }
          } else {
            // Auto-play forced opponent puzzle reply after brief pause
            setPuzzleStepIdx(nextIdx);
            const oppUci = activePuzzle.solutionUci[nextIdx];
            window.setTimeout(() => {
              const rFrom = oppUci.slice(0, 2) as Square;
              const rTo = oppUci.slice(2, 4) as Square;
              const rPromo = oppUci.length > 4 ? (oppUci[4] as PieceSymbol) : undefined;
              const afterReply = safeCreateChess(startFen);
              for (const s of nextHistory) {
                try {
                  afterReply.move(s);
                } catch {
                  break;
                }
              }
              let replyMove: Move | null = null;
              try {
                replyMove = afterReply.move({ from: rFrom, to: rTo, promotion: rPromo });
              } catch {
                replyMove = null;
              }
              if (replyMove) {
                soundEngine.playMove();
                setLastMoveAnim({ from: replyMove.from, to: replyMove.to });
                setSanHistory([...nextHistory, replyMove.san]);
                setViewPly(nextHistory.length + 1);
                setPuzzleStepIdx(nextIdx + 1);
              }
            }, 420);
          }
        } else {
          // Wrong puzzle move: briefly revert and prompt retry
          setPuzzleStatus('wrong');
          setPuzzleStreak(0);
          if (isDailyPuzzleActive && !myDailySolve && !localDailySolve) {
            setDailyMistakes((m) => m + 1);
          }
          soundEngine.playIllegal();
          window.setTimeout(() => {
            setSanHistory(sanHistory);
            setViewPly(sanHistory.length);
            setLastMoveAnim(null);
          }, 420);
        }
        return true;
      }

      // Check standard game end conditions
      const over = evaluateGameEnd(nextChess, nextHistory);
      if (over) {
        setGameOver(over);
        setShowGameOverModal(true);
      }

      return true;
    },
    [
      config.mode,
      config.playerColor,
      config.touchClockMode,
      config.autoPunchBotClock,
      activeOnlineMatch,
      onlineMovePending,
      startFen,
      sanHistory,
      activeTimeControl,
      activeOpening,
      openingStepIdx,
      activePuzzle,
      puzzleStepIdx,
      solvedPuzzleIds,
      isDailyPuzzleActive,
      myDailySolve,
      localDailySolve,
      dailyDateKey,
      dailyMistakes,
      authUser,
      playerProfile,
      isOnlineNetwork,
      evaluateGameEnd,
    ]
  );

  const commitMoveRef = useRef(commitMove);
  commitMoveRef.current = commitMove;

  // Touch Chess Clock punch handler: stops mover's clock, applies Fischer increment, starts opponent's turn
  const handlePunchClock = useCallback(
    (side?: Color) => {
      if (!awaitingClockPunch || gameOver) return;
      if (side && side !== awaitingClockPunch) return;
      soundEngine.playClockPunch();
      const punchedColor = awaitingClockPunch;
      if (activeTimeControl.incrementSeconds > 0) {
        setClocks((prev) => ({
          ...prev,
          [punchedColor]: prev[punchedColor] + activeTimeControl.incrementSeconds,
        }));
      }
      setAwaitingClockPunch(null);
      turnStartMsRef.current = performance.now();
      lastTickSecondRef.current = -1;
      setTurnElapsedSec(0);
    },
    [awaitingClockPunch, gameOver, activeTimeControl.incrementSeconds]
  );

  // Handle square interaction from 3D raycaster OR 2D board
  const handleSquareClick = useCallback(
    (sq: Square) => {
      if (phase !== 'playing' || isViewingHistory || gameOver || aiThinking) return;
      // Automatically tuck controls away the moment the user interacts with the board
      if (controlsOpen) setControlsOpen(false);
      if (config.mode === 'puzzle' && puzzleStatus === 'solved') return;

      // In Opening Repertoire Trainer, only allow moving on the practiced side's turn while active
      if (config.mode === 'opening') {
        if (
          !activeOpening ||
          openingStatus === 'completed' ||
          displayedChess.turn() !== activeOpening.side
        ) {
          return;
        }
      }

      // Block board moves during Bot vs Bot duels or while waiting for the previous player to touch the clock
      if (config.mode === 'bot' || awaitingClockPunch !== null) return;

      // In AI mode, only allow human to move their assigned color
      if (config.mode === 'ai' && displayedChess.turn() !== config.playerColor) return;

      // In Online Ranked mode, enforce active status and player turn strictly
      if (config.mode === 'online') {
        if (
          !activeOnlineMatch ||
          activeOnlineMatch.status !== 'active' ||
          !myOnlineColor ||
          onlineMovePending ||
          displayedChess.turn() !== myOnlineColor
        ) {
          return;
        }
      }

      const clickedPiece = displayedChess.get(sq);

      // If a square is already selected, attempt move if destination is legal
      if (selectedSquare) {
        if (selectedSquare === sq) {
          setSelectedSquare(null);
          return;
        }
        const legalMoves = displayedChess.moves({ square: selectedSquare, verbose: true });
        const matching = legalMoves.filter((m) => m.to === sq);
        if (matching.length > 0) {
          if (matching.some((m) => m.promotion)) {
            setPendingPromotion({
              from: selectedSquare,
              to: sq,
              color: displayedChess.turn(),
            });
            return;
          }
          commitMove(selectedSquare, sq);
          return;
        }
      }

      // Otherwise select own piece on current turn
      if (clickedPiece && clickedPiece.color === displayedChess.turn()) {
        soundEngine.playSelect();
        setSelectedSquare(sq);
        if (puzzleStatus === 'wrong') setPuzzleStatus('solving');
        if (openingStatus === 'wrong') setOpeningStatus('ready');
      } else {
        setSelectedSquare(null);
      }
    },
    [
      phase,
      isViewingHistory,
      gameOver,
      aiThinking,
      controlsOpen,
      config.mode,
      config.playerColor,
      awaitingClockPunch,
      activeOpening,
      openingStatus,
      activeOnlineMatch,
      myOnlineColor,
      onlineMovePending,
      displayedChess,
      selectedSquare,
      commitMove,
      puzzleStatus,
    ]
  );

  const handleToggleControlsPopup = useCallback(() => {
    if (phase !== 'playing' || setupOpen || pendingPromotion || showGameOverModal) return;
    soundEngine.playUiClick();
    setControlsOpen((prev) => !prev);
    setShowGestureTip(false);
  }, [phase, setupOpen, pendingPromotion, showGameOverModal]);

  const handleMicroStripTap = useCallback(() => {
    const now = performance.now();
    if (now - lastMicroStripTapRef.current < 340) {
      lastMicroStripTapRef.current = 0;
      handleToggleControlsPopup();
    } else {
      lastMicroStripTapRef.current = now;
    }
  }, [handleToggleControlsPopup]);

  useEffect(() => {
    onSquareClickRef.current = handleSquareClick;
  }, [handleSquareClick]);

  useEffect(() => {
    onBackgroundDoubleTapRef.current = handleToggleControlsPopup;
  }, [handleToggleControlsPopup]);

  // Show a brief, one-time gesture tip when entering active play
  useEffect(() => {
    if (phase !== 'playing' || gestureTipShownRef.current) return;
    gestureTipShownRef.current = true;
    setShowGestureTip(true);
    const timer = window.setTimeout(() => setShowGestureTip(false), 2800);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // Mount Three.js scene ONCE in isolated ref container
  useEffect(() => {
    if (!canvasMountRef.current) return;
    const initialBoardTheme = savedActiveSnapshot?.theme ?? initialPrefs.theme;
    const initialShowCoords =
      savedActiveSnapshot?.showCoordinates ?? initialPrefs.showCoordinates;
    const scene = new ChessScene3D(
      canvasMountRef.current,
      (sq) => onSquareClickRef.current(sq),
      initialBoardTheme,
      initialShowCoords,
      () => onBackgroundDoubleTapRef.current(),
      initialPrefs.animateMoves
    );
    sceneRef.current = scene;
    scene.setBoardScale(initialPrefs.boardScale);
    if (savedActiveSnapshot) {
      scene.setTitleShowcase(false);
      const sidePreset: CameraPreset =
        savedActiveSnapshot.config.mode === 'ai' && savedActiveSnapshot.config.playerColor === 'b'
          ? 'black'
          : 'white';
      scene.setCameraPreset(sidePreset);
    }
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [
    initialPrefs.theme,
    initialPrefs.showCoordinates,
    initialPrefs.animateMoves,
    savedActiveSnapshot,
  ]);

  // Sync theme to 3D scene
  useEffect(() => {
    sceneRef.current?.applyTheme(theme);
  }, [theme]);

  // Sync algebraic board coordinate labels to 3D scene
  useEffect(() => {
    sceneRef.current?.setShowCoordinates(showCoordinates);
  }, [showCoordinates]);

  // Sync piece movement animation preference (fluid vs instant) to 3D scene
  useEffect(() => {
    sceneRef.current?.setAnimateMoves(animateMoves);
  }, [animateMoves]);

  // Sync mobile/portrait board zoom scale to 3D scene
  useEffect(() => {
    sceneRef.current?.setBoardScale(boardScale);
  }, [boardScale]);

  // Sync Title Showcase camera mode
  useEffect(() => {
    sceneRef.current?.setTitleShowcase(phase === 'title');
  }, [phase]);

  // Sync camera lock
  useEffect(() => {
    sceneRef.current?.setCameraLocked(cameraLocked);
  }, [cameraLocked]);

  const isReviewMode = Boolean(
    gameOver || reviewReport || (drawerOpen && drawerTab === 'review') || isViewingHistory
  );

  // Sync complete board visual state into 3D scene
  useEffect(() => {
    sceneRef.current?.syncState({
      fen: displayedFen,
      selectedSquare,
      legalTargets,
      captureTargets,
      lastMove: lastMoveSquares,
      checkSquare,
      hintOriginSquare: progressiveHint && progressiveHint.level >= 2 ? progressiveHint.from : null,
      hintTargetSquare: progressiveHint && progressiveHint.level >= 3 ? progressiveHint.to : null,
      arrows: visualArrows,
      ghostPiece,
      threatOverlay,
      showThreatMap,
      reviewMode: isReviewMode,
      lastMoveAnimation: lastMoveAnim,
      capturedByWhite,
      capturedByBlack,
    });
  }, [
    displayedFen,
    selectedSquare,
    legalTargets,
    captureTargets,
    lastMoveSquares,
    checkSquare,
    progressiveHint,
    visualArrows,
    ghostPiece,
    threatOverlay,
    showThreatMap,
    isReviewMode,
    lastMoveAnim,
    capturedByWhite,
    capturedByBlack,
  ]);

  // Trigger AI Web Worker response for Single Player (vs AI) and Bot vs Bot duels
  const displayedTurn = displayedChess.turn();
  useEffect(() => {
    const isAiReplyTurn =
      config.mode === 'ai' &&
      displayedTurn !== config.playerColor &&
      awaitingClockPunch === null;
    const isBotDuelTurn =
      config.mode === 'bot' && !botPaused && awaitingClockPunch === null;

    if (
      phase !== 'playing' ||
      gameOver ||
      isViewingHistory ||
      (!isAiReplyTurn && !isBotDuelTurn)
    ) {
      setAiThinking(false);
      return;
    }

    const activeDifficulty =
      config.mode === 'bot'
        ? displayedTurn === 'w'
          ? normalizeDifficultyId(config.botWhiteDifficulty ?? 'intermediate')
          : normalizeDifficultyId(config.botBlackDifficulty ?? 'advanced')
        : normalizeDifficultyId(config.difficulty);
    const minPacingMs = config.mode === 'bot' ? 120 : 0;

    const token = ++aiTurnTokenRef.current;
    let replyTimer: number | null = null;
    setAiThinking(true);
    const startTs = performance.now();

    engineClient
      .getAiMove(displayedFen, activeDifficulty)
      .then((res) => {
        if (token !== aiTurnTokenRef.current) return;
        const elapsed = performance.now() - startTs;
        const delay = minPacingMs > 0 ? Math.max(0, minPacingMs - elapsed) : 0;
        const applyBotMove = () => {
          if (token !== aiTurnTokenRef.current) return;
          setAiThinking(false);
          if (res.bestMove) {
            commitMoveRef.current(
              res.bestMove.from,
              res.bestMove.to,
              res.bestMove.promotion
            );
          }
        };
        if (delay <= 0) {
          applyBotMove();
        } else {
          replyTimer = window.setTimeout(applyBotMove, delay);
        }
      })
      .catch(() => {
        if (token === aiTurnTokenRef.current) setAiThinking(false);
      });

    return () => {
      aiTurnTokenRef.current++;
      if (replyTimer !== null) {
        window.clearTimeout(replyTimer);
        replyTimer = null;
      }
    };
  }, [
    phase,
    config.mode,
    config.difficulty,
    config.botWhiteDifficulty,
    config.botBlackDifficulty,
    config.playerColor,
    awaitingClockPunch,
    botPaused,
    gameOver,
    isViewingHistory,
    displayedTurn,
    displayedFen,
  ]);

  // Background position evaluation for eval bar, Multi-PV, hints, and Coach (disabled during live ranked online play & official timed Daily Puzzle runs)
  const hideEngineAssist =
    isLiveOnlineMatch || (isOfficialDailyRun && puzzleStatus !== 'solved');

  useEffect(() => {
    if (phase !== 'playing' || gameOver || hideEngineAssist) return;
    if (config.mode === 'ai' && displayedChess.turn() !== config.playerColor && !isViewingHistory) {
      return;
    }

    const token = ++analysisTokenRef.current;
    setAnalyzingPosition(true);

    const timer = window.setTimeout(() => {
      engineClient
        .analyze(displayedFen, { depth: 3, maxTimeMs: 420, multiPv: 3, includeThreat: true })
        .then((res) => {
          if (token !== analysisTokenRef.current) return;
          setEngineAnalysis(res);
          setAnalyzingPosition(false);
        })
        .catch(() => {
          if (token === analysisTokenRef.current) setAnalyzingPosition(false);
        });
    }, 120);

    return () => window.clearTimeout(timer);
  }, [
    phase,
    displayedFen,
    displayedChess,
    config.mode,
    config.playerColor,
    gameOver,
    isViewingHistory,
    hideEngineAssist,
  ]);

  // Live per-turn elapsed seconds ticker for Touch Clock & Tap-Out awareness
  useEffect(() => {
    if (phase !== 'playing' || gameOver || (config.mode === 'bot' && botPaused)) {
      return;
    }
    const tick = window.setInterval(() => {
      setTurnElapsedSec(Math.max(0, Math.floor((performance.now() - turnStartMsRef.current) / 1000)));
    }, 500);
    return () => window.clearInterval(tick);
  }, [phase, gameOver, config.mode, botPaused]);

  // Chess Clocks tick (active during timed AI, Local, Bot, or live Online games after move 1)
  useEffect(() => {
    const isTimedOnline =
      config.mode === 'online' &&
      activeOnlineMatch?.status === 'active' &&
      activeOnlineMatch.initialSeconds > 0;
    const isTimedOffline =
      (config.mode === 'ai' || config.mode === 'local' || config.mode === 'bot') &&
      activeTimeControl.initialSeconds > 0;

    if (
      phase !== 'playing' ||
      gameOver ||
      (config.mode === 'bot' && botPaused) ||
      (!isTimedOffline && !isTimedOnline) ||
      sanHistory.length === 0
    ) {
      return;
    }

    // In Touch Clock mode, the player who just moved keeps losing time until they punch their clock
    const turn: Color = awaitingClockPunch ?? liveChess.turn();
    let flagged = false;
    const interval = window.setInterval(() => {
      setClocks((prev) => {
        const nextVal = Math.max(0, prev[turn] - 0.1);

        // Distinct final-10s tick-tock time pressure cue
        if (nextVal > 0 && nextVal <= 10) {
          const wholeSec = Math.ceil(nextVal);
          if (wholeSec !== lastTickSecondRef.current) {
            lastTickSecondRef.current = wholeSec;
            soundEngine.playClockTickTock(wholeSec % 2 === 0, wholeSec);
          }
        }

        if (nextVal <= 0 && !flagged) {
          flagged = true;
          const winner: Color = turn === 'w' ? 'b' : 'w';
          const pacing = computeMovePacingSummary(
            sanHistory,
            moveTimesMs,
            safeCreateChess(startFen).turn()
          );
          const totalMatchMs = Math.max(
            1000,
            Math.round(performance.now() - matchStartMsRef.current)
          );
          const awaitingTapOut = awaitingClockPunch === turn;
          const opponentRemainingSec = turn === 'w' ? prev.b : prev.w;
          const timeoutSummary: TimeoutSummary = {
            timedOutColor: turn,
            totalMatchMs,
            movesPlayed: sanHistory.length,
            whiteTotalMs: pacing.white.totalMs,
            blackTotalMs: pacing.black.totalMs,
            whiteAvgMs: pacing.white.avgMs,
            blackAvgMs: pacing.black.avgMs,
            opponentRemainingSec,
            awaitingTapOut,
          };

          if (isTimedOnline && activeOnlineMatch) {
            setTimeoutBanner(timeoutSummary);
            finishOnlineMatch({
              match: activeOnlineMatch,
              winner,
              reason: 'Time Expired',
              whiteClockSec: turn === 'w' ? 0 : prev.w,
              blackClockSec: turn === 'b' ? 0 : prev.b,
            }).catch(() => {
              // ignore duplicate timeout settlement races
            });
          } else {
            const over: GameOverState = {
              winner,
              resultCode: winner === 'w' ? '1-0' : '0-1',
              reason: awaitingTapOut ? 'Tap-Out Time Expired' : 'Time Expired',
              timeoutSummary,
            };
            setAwaitingClockPunch(null);
            setTimeoutBanner(timeoutSummary);
            setGameOver(over);
            setShowGameOverModal(true);
            soundEngine.playGameOver(config.mode !== 'ai' || winner === config.playerColor);
            recordFinishedGame(over, sanHistory, liveChess.fen(), liveChess.pgn());
          }
        }
        return { ...prev, [turn]: nextVal };
      });
    }, 100);

    return () => window.clearInterval(interval);
  }, [
    phase,
    gameOver,
    botPaused,
    awaitingClockPunch,
    activeTimeControl.initialSeconds,
    config.mode,
    config.playerColor,
    activeOnlineMatch,
    sanHistory,
    moveTimesMs,
    startFen,
    liveChess,
    recordFinishedGame,
  ]);

  const clearOpeningTimer = useCallback(() => {
    openingTokenRef.current++;
    if (openingReplyTimerRef.current !== null) {
      window.clearTimeout(openingReplyTimerRef.current);
      openingReplyTimerRef.current = null;
    }
  }, []);

  // Launch an Opening Repertoire Practice session (White or Black optimal responses)
  const startOpeningPractice = useCallback(
    (line: OpeningRepertoireLine) => {
      clearOpeningTimer();
      aiTurnTokenRef.current++;
      setActiveMatchId(null);
      setActiveOnlineMatch(null);
      lastSyncedOnlineMatchIdRef.current = null;
      lastSyncedOnlineMoveCountRef.current = -1;
      setIsDailyPuzzleActive(false);
      setActivePuzzle(null);

      setConfig((prev) => ({
        ...prev,
        mode: 'opening',
        playerColor: line.side,
      }));
      setPhase('playing');
      setSetupOpen(false);
      setControlsOpen(false);
      setShowGameOverModal(false);
      setGameOver(null);
      setSelectedSquare(null);
      setProgressiveHint(null);
      setEngineAnalysis(null);
      setReviewReport(null);
      setCoachMessages([]);
      setLastMoveAnim(null);
      setRedoStack([]);
      setRedoTimeStack([]);
      setConfirmAction(null);
      setAiThinking(false);

      setActiveOpening(line);
      setOpeningStepIdx(0);
      setOpeningStatus('ready');
      setOpeningMistakes(0);
      setStartFen(START_FEN);
      setSanHistory([]);
      setMoveTimesMs([]);
      setTimeoutBanner(null);
      setTurnElapsedSec(0);
      lastTickSecondRef.current = -1;
      turnStartMsRef.current = performance.now();
      matchStartMsRef.current = performance.now();
      setViewPly(0);

      const sidePreset: CameraPreset = line.side === 'b' ? 'black' : 'white';
      sceneRef.current?.setCameraPreset(sidePreset);
      setBoard2dFlipped(line.side === 'b');

      if (line.side === 'b' && line.steps.length > 0) {
        const firstStep = line.steps[0];
        setOpeningFeedback(`Opponent opens with 1. ${firstStep.san}...`);
        const token = ++openingTokenRef.current;
        openingReplyTimerRef.current = window.setTimeout(() => {
          if (token !== openingTokenRef.current) return;
          const probe = new Chess(START_FEN);
          const firstMove = probe.move(firstStep.san);
          if (!firstMove) return;
          soundEngine.playMove();
          setLastMoveAnim({ from: firstMove.from, to: firstMove.to });
          setSanHistory([firstMove.san]);
          setViewPly(1);
          setOpeningStepIdx(1);
          setOpeningFeedback(
            `White played 1. ${firstMove.san}. Find Black's optimal response in the ${line.name}.`
          );
        }, 380);
      } else {
        setOpeningFeedback(
          `Your turn as White. Play the optimal opening move for the ${line.name}: ${line.variation}.`
        );
      }
    },
    [clearOpeningTimer]
  );

  const handleRestartOpeningPractice = useCallback(() => {
    if (activeOpening) {
      startOpeningPractice(activeOpening);
    }
  }, [activeOpening, startOpeningPractice]);

  // Launch a new offline game with chosen configuration
  const startMatch = useCallback(
    (nextConfig: GameConfig, customPuzzle?: ChessPuzzle, keepDaily?: boolean) => {
      clearOpeningTimer();
      aiTurnTokenRef.current++;
      setActiveMatchId(null);
      setActiveOnlineMatch(null);
      lastSyncedOnlineMatchIdRef.current = null;
      lastSyncedOnlineMoveCountRef.current = -1;

      if (nextConfig.mode === 'opening') {
        startOpeningPractice(activeOpening ?? OPENING_REPERTOIRE[0]);
        setAcademySubTab('openings');
        setDrawerTab('academy');
        setDrawerOpen(true);
        return;
      }

      setActiveOpening(null);
      setIsDailyPuzzleActive(Boolean(keepDaily && nextConfig.mode === 'puzzle'));
      setConfig(nextConfig);
      setPhase('playing');
      setSetupOpen(false);
      setControlsOpen(false);
      setShowGameOverModal(false);
      setGameOver(null);
      setSelectedSquare(null);
      setProgressiveHint(null);
      setEngineAnalysis(null);
      setReviewReport(null);
      setCoachMessages([]);
      setLastMoveAnim(null);
      setRedoStack([]);
      setRedoTimeStack([]);
      setConfirmAction(null);
      setAiThinking(false);
      setBotPaused(false);
      setAwaitingClockPunch(null);
      setTimeoutBanner(null);
      setTurnElapsedSec(0);
      lastTickSecondRef.current = -1;
      turnStartMsRef.current = performance.now();
      matchStartMsRef.current = performance.now();

      if (nextConfig.mode === 'puzzle') {
        const puz = customPuzzle ?? CURATED_PUZZLES[0];
        setActivePuzzle(puz);
        setPuzzleStepIdx(0);
        setPuzzleStatus('solving');
        setStartFen(puz.fen);
        setSanHistory([]);
        setMoveTimesMs([]);
        setViewPly(0);
        const puzTurn = safeCreateChess(puz.fen).turn();
        sceneRef.current?.setCameraPreset(puzTurn === 'w' ? 'white' : 'black');
        setBoard2dFlipped(puzTurn === 'b');
        return;
      }

      setActivePuzzle(null);
      setStartFen(START_FEN);
      setSanHistory([]);
      setMoveTimesMs([]);
      setViewPly(0);

      const tc = TIME_CONTROLS.find((t) => t.id === nextConfig.timeControlId) ?? TIME_CONTROLS[0];
      setClocks({ w: tc.initialSeconds, b: tc.initialSeconds });

      const sidePreset: CameraPreset =
        nextConfig.mode === 'ai' && nextConfig.playerColor === 'b' ? 'black' : 'white';
      sceneRef.current?.setCameraPreset(sidePreset);
      setBoard2dFlipped(sidePreset === 'black');
    },
    [clearOpeningTimer, startOpeningPractice, activeOpening]
  );

  // Launch Today's Daily Tactical Puzzle (synchronized for all users worldwide)
  const handleStartDailyPuzzle = useCallback(() => {
    setDailyMistakes(0);
    if (myDailySolve) {
      setDailyElapsedMs(myDailySolve.solveTimeMs);
      dailyStartMsRef.current = null;
    } else if (localDailySolve) {
      setDailyElapsedMs(localDailySolve.solveTimeMs);
      dailyStartMsRef.current = null;
    } else {
      setDailyElapsedMs(0);
      dailyStartMsRef.current = performance.now();
    }
    startMatch({ ...config, mode: 'puzzle' }, dailyPuzzle, true);
    setDrawerOpen(false);
  }, [config, dailyPuzzle, myDailySolve, localDailySolve, startMatch]);

  // Enter or resume an online multiplayer match
  const handleEnterOnlineMatch = useCallback(
    (match: OnlineMatchDoc) => {
      clearOpeningTimer();
      aiTurnTokenRef.current++;
      lastSyncedOnlineMatchIdRef.current = null;
      lastSyncedOnlineMoveCountRef.current = -1;
      onlineGameOverShownRef.current = match.status === 'finished' ? match.matchId : null;
      const mySide: Color = authUser && match.blackUid === authUser.uid ? 'b' : 'w';

      setConfig((prev) => ({
        ...prev,
        mode: 'online',
        playerColor: mySide,
        timeControlId: match.timeControlId,
      }));
      setPhase('playing');
      setSetupOpen(false);
      setControlsOpen(false);
      setActivePuzzle(null);
      setActiveOpening(null);
      setIsDailyPuzzleActive(false);
      setShowGameOverModal(false);
      setGameOver(null);
      setSelectedSquare(null);
      setProgressiveHint(null);
      setEngineAnalysis(null);
      setReviewReport(null);
      setCoachMessages([]);
      setLastMoveAnim(null);
      setRedoStack([]);
      setRedoTimeStack([]);
      setConfirmAction(null);
      setAiThinking(false);
      setBotPaused(false);
      setAwaitingClockPunch(null);
      setTimeoutBanner(null);
      setTurnElapsedSec(0);
      lastTickSecondRef.current = -1;
      turnStartMsRef.current = performance.now();
      matchStartMsRef.current = performance.now();
      setActiveMatchId(match.matchId);
      setActiveOnlineMatch(match);

      sceneRef.current?.setCameraPreset(mySide === 'b' ? 'black' : 'white');
      setBoard2dFlipped(mySide === 'b');

      if (match.status === 'active') {
        setDrawerOpen(false);
      }
    },
    [authUser, clearOpeningTimer]
  );

  const handleSignInGoogle = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const handleSignOut = useCallback(async () => {
    setActiveMatchId(null);
    setActiveOnlineMatch(null);
    await signOutGoogle();
  }, []);

  const handleSignInEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmail(email, password);
  }, []);

  const handleSignUpEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      await signUpWithEmail(email, password, displayName);
      const updated = saveLocalPlayerIdentity(displayName, '');
      setLocalIdentity(updated);
    },
    []
  );

  const handleResendVerification = useCallback(async () => {
    await resendVerificationEmail();
  }, []);

  const handleRefreshVerification = useCallback(async (): Promise<boolean> => {
    const user = await refreshAuthUser();
    if (user) {
      setAuthUser(user);
      if (user.emailVerified) {
        setVerifiedRefreshTick((t) => t + 1);
      }
    }
    return Boolean(user?.emailVerified);
  }, []);

  const handleSendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordReset(email);
  }, []);

  const handleUpdateProfile = useCallback(
    async (displayName: string, bio: string) => {
      // Always persist local offline identity immediately so offline & signed-out edits work reliably
      const updated = saveLocalPlayerIdentity(displayName, bio);
      setLocalIdentity(updated);
      if (authUser?.emailVerified) {
        await updatePlayerProfileInfo(
          authUser.uid,
          updated.displayName,
          updated.bio,
          playerProfile?.photoURL ?? authUser.photoURL ?? ''
        );
      }
    },
    [authUser, playerProfile]
  );

  const handleCreateOnlineMatch = useCallback(
    async (opts: { preferredColor: 'w' | 'b' | 'random'; timeControlId: string; isPublic: boolean }) => {
      if (!playerProfile) return;
      const created = await createOnlineMatch({
        profile: playerProfile,
        preferredColor: opts.preferredColor,
        timeControlId: opts.timeControlId,
        isPublic: opts.isPublic,
      });
      handleEnterOnlineMatch(created);
    },
    [playerProfile, handleEnterOnlineMatch]
  );

  const handleJoinOnlineMatch = useCallback(
    async (codeOrId: string): Promise<string | null> => {
      if (!playerProfile) return 'Sign in with Google first to join an online match.';
      const res = await joinOnlineMatch(codeOrId, playerProfile);
      if (res.error) return res.error;
      if (res.match) {
        handleEnterOnlineMatch(res.match);
      }
      return null;
    },
    [playerProfile, handleEnterOnlineMatch]
  );

  const handleQuickMatch = useCallback(
    async (
      timeControlId: string
    ): Promise<{ action: 'joined' | 'created'; match?: OnlineMatchDoc; error?: string }> => {
      if (!playerProfile || !authUser?.emailVerified) {
        return {
          action: 'created',
          error: 'Sign in with Google (Gmail) first to connect with online players.',
        };
      }
      const candidates = openMatches.filter(
        (m) => m.creatorUid !== authUser.uid && m.status === 'waiting'
      );
      const exactTc = candidates.find((m) => m.timeControlId === timeControlId);
      const target = exactTc ?? candidates[0];

      if (target) {
        const joined = await joinOnlineMatch(target.roomCode, playerProfile);
        if (joined.match) {
          handleEnterOnlineMatch(joined.match);
          return { action: 'joined', match: joined.match };
        }
      }

      const created = await createOnlineMatch({
        profile: playerProfile,
        preferredColor: 'random',
        timeControlId,
        isPublic: true,
      });
      handleEnterOnlineMatch(created);
      return { action: 'created', match: created };
    },
    [playerProfile, authUser, openMatches, handleEnterOnlineMatch]
  );

  const handleAbortWaitingMatch = useCallback(
    async (matchId: string) => {
      await abortWaitingMatch(matchId);
      if (activeMatchId === matchId) {
        setActiveMatchId(null);
        setActiveOnlineMatch(null);
      }
    },
    [activeMatchId]
  );

  const handleSendMatchMessage = useCallback(
    async (text: string) => {
      if (!activeOnlineMatch || !playerProfile) return;
      await sendMatchMessage({
        match: activeOnlineMatch,
        profile: playerProfile,
        text,
      });
    },
    [activeOnlineMatch, playerProfile]
  );

  const handleReplayOnlineMatch = useCallback(
    (match: OnlineMatchDoc) => {
      clearOpeningTimer();
      setActiveMatchId(null);
      setActiveOnlineMatch(null);
      lastSyncedOnlineMatchIdRef.current = null;
      lastSyncedOnlineMoveCountRef.current = -1;
      try {
        const probe = new Chess();
        if (match.pgn.trim()) probe.loadPgn(match.pgn);
        const history = probe.history();
        setStartFen(START_FEN);
        setSanHistory(history);
        setMoveTimesMs(new Array(history.length).fill(0));
        setViewPly(history.length);
        setRedoStack([]);
        setRedoTimeStack([]);
        setGameOver(null);
        setActivePuzzle(null);
        setActiveOpening(null);
        setIsDailyPuzzleActive(false);
        setConfig((prev) => ({ ...prev, mode: 'analysis' }));
        setReviewReport(null);
        setLastMoveAnim(null);
        setPhase('playing');
        setDrawerTab('moves');
      } catch {
        // ignore invalid pgn
      }
    },
    [clearOpeningTimer]
  );

  // Clean up any pending opening reply timer on unmount
  useEffect(() => {
    return () => {
      clearOpeningTimer();
    };
  }, [clearOpeningTimer]);

  // Resume saved local game from Title Screen
  const handleResumeSaved = useCallback(() => {
    if (!savedActiveSnapshot) return;
    setConfig(savedActiveSnapshot.config);
    setStartFen(savedActiveSnapshot.startFen);
    setSanHistory(savedActiveSnapshot.sanHistory);
    setMoveTimesMs(savedActiveSnapshot.moveTimesMs ?? []);
    turnStartMsRef.current = performance.now();
    setViewPly(savedActiveSnapshot.sanHistory.length);
    setClocks(savedActiveSnapshot.clocks);
    setTheme(savedActiveSnapshot.theme);
    setViewDim(savedActiveSnapshot.viewDim);
    setPhase('playing');
    const sidePreset: CameraPreset =
      savedActiveSnapshot.config.mode === 'ai' && savedActiveSnapshot.config.playerColor === 'b'
        ? 'black'
        : 'white';
    sceneRef.current?.setCameraPreset(sidePreset);
    setBoard2dFlipped(sidePreset === 'black');
  }, [savedActiveSnapshot]);

  // Progressive 5-Level Hint Trigger (disabled during live ranked online play and official Daily timed runs)
  const handleRequestHint = useCallback(
    async (explicitLevel?: 1 | 2 | 3 | 4 | 5) => {
      if (
        phase !== 'playing' ||
        gameOver ||
        isViewingHistory ||
        isLiveOnlineMatch ||
        (isOfficialDailyRun && puzzleStatus !== 'solved')
      ) {
        return;
      }
      soundEngine.playHint();

      // In Opening Repertoire Trainer, ground hint directly in the optimal book response
      if (
        config.mode === 'opening' &&
        activeOpening &&
        openingStepIdx < activeOpening.steps.length
      ) {
        const nextLevel =
          explicitLevel ??
          (progressiveHint ? (Math.min(5, progressiveHint.level + 1) as 1 | 2 | 3 | 4 | 5) : 1);
        const step = activeOpening.steps[openingStepIdx];
        const probe = safeCreateChess(displayedFen);
        let m: Move | null = null;
        try {
          m = probe.move(step.san);
        } catch {
          m = null;
        }
        const piece = m ? displayedChess.get(m.from) : null;
        if (m && piece) {
          setProgressiveHint({
            level: nextLevel,
            zoneText: `${activeOpening.eco} ${activeOpening.name}: ${activeOpening.description}`,
            pieceText: `Develop or activate your piece on ${m.from}.`,
            targetSquareText: `Place the piece on ${m.to} to stay in main-line theory.`,
            tacticalIdeaText: step.note,
            fullMoveText: `Optimal book move: ${m.san} — ${step.note}`,
            from: m.from,
            to: m.to,
            san: m.san,
            pieceType: piece.type,
            pieceColor: piece.color,
            tacticTag: `${activeOpening.eco} Theory`,
            pvSan: [m.san],
            scoreLabel: 'Book',
          });
          return;
        }
      }

      // In puzzle mode, ground hint directly in the verified puzzle solution
      if (config.mode === 'puzzle' && activePuzzle && puzzleStepIdx < activePuzzle.solutionUci.length) {
        const nextLevel = explicitLevel ?? (progressiveHint ? (Math.min(5, progressiveHint.level + 1) as 1 | 2 | 3 | 4 | 5) : 1);
        const uci = activePuzzle.solutionUci[puzzleStepIdx];
        const from = uci.slice(0, 2) as Square;
        const to = uci.slice(2, 4) as Square;
        const promo = uci.length > 4 ? (uci[4] as PieceSymbol) : undefined;
        const probe = safeCreateChess(displayedFen);
        let m: Move | null = null;
        try {
          m = probe.move({ from, to, promotion: promo });
        } catch {
          m = null;
        }
        const piece = displayedChess.get(from);
        if (m && piece) {
          setProgressiveHint({
            level: nextLevel,
            zoneText: activePuzzle.themeHint,
            pieceText: `Focus on your piece at ${from}.`,
            targetSquareText: `Calculate a strike toward ${to}.`,
            tacticalIdeaText: `${activePuzzle.category}: ${activePuzzle.themeHint}`,
            fullMoveText: activePuzzle.explanation,
            from,
            to,
            san: m.san,
            pieceType: piece.type,
            pieceColor: piece.color,
            tacticTag: activePuzzle.category,
            pvSan: [m.san],
            scoreLabel: 'Tactic',
          });
          return;
        }
      }

      const nextLevel =
        explicitLevel ??
        (progressiveHint ? (Math.min(5, progressiveHint.level + 1) as 1 | 2 | 3 | 4 | 5) : 1);

      let analysis = engineAnalysis;
      if (!analysis || analysis.fen !== displayedFen) {
        setAnalyzingPosition(true);
        try {
          analysis = await engineClient.analyze(displayedFen, {
            depth: 3,
            maxTimeMs: 550,
            multiPv: 3,
            includeThreat: true,
          });
          setEngineAnalysis(analysis);
        } finally {
          setAnalyzingPosition(false);
        }
      }

      if (analysis) {
        const hint = buildProgressiveHint(displayedFen, analysis, nextLevel);
        if (hint) setProgressiveHint(hint);
      }
    },
    [
      phase,
      gameOver,
      isViewingHistory,
      isLiveOnlineMatch,
      isOfficialDailyRun,
      puzzleStatus,
      config.mode,
      activeOpening,
      openingStepIdx,
      activePuzzle,
      puzzleStepIdx,
      progressiveHint,
      displayedFen,
      displayedChess,
      engineAnalysis,
    ]
  );

  // Undo & Redo (disabled during online ranked matches, opening trainer, and official daily runs)
  const handleUndo = useCallback(() => {
    if (
      sanHistory.length === 0 ||
      aiThinking ||
      config.mode === 'online' ||
      config.mode === 'opening' ||
      isOfficialDailyRun
    ) {
      return;
    }
    aiTurnTokenRef.current++;
    const pliesToUndo =
      config.mode === 'ai' &&
      !gameOver &&
      liveChess.turn() === config.playerColor &&
      sanHistory.length >= 2
        ? 2
        : 1;
    const removed = sanHistory.slice(sanHistory.length - pliesToUndo);
    const removedTimes = moveTimesMs.slice(Math.max(0, moveTimesMs.length - pliesToUndo));
    const nextHist = sanHistory.slice(0, sanHistory.length - pliesToUndo);
    setSanHistory(nextHist);
    setMoveTimesMs(moveTimesMs.slice(0, nextHist.length));
    setRedoStack((prev) => [...removed, ...prev]);
    setRedoTimeStack((prev) => [...removedTimes, ...prev]);
    turnStartMsRef.current = performance.now();
    setViewPly(nextHist.length);
    setGameOver(null);
    setShowGameOverModal(false);
    setSelectedSquare(null);
    setProgressiveHint(null);
    setLastMoveAnim(null);
    setAwaitingClockPunch(null);
    soundEngine.playSelect();
  }, [
    sanHistory,
    aiThinking,
    config.mode,
    config.playerColor,
    isOfficialDailyRun,
    gameOver,
    liveChess,
  ]);

  const handleRedo = useCallback(() => {
    if (
      redoStack.length === 0 ||
      aiThinking ||
      config.mode === 'online' ||
      config.mode === 'opening' ||
      isOfficialDailyRun
    ) {
      return;
    }
    const nextSan = redoStack[0];
    const nextTime = redoTimeStack[0] ?? 0;
    const nextHist = [...sanHistory, nextSan];
    setSanHistory(nextHist);
    setMoveTimesMs((prev) => [...prev, nextTime]);
    setRedoStack((prev) => prev.slice(1));
    setRedoTimeStack((prev) => prev.slice(1));
    turnStartMsRef.current = performance.now();
    setViewPly(nextHist.length);
    setSelectedSquare(null);
    setLastMoveAnim(null);
    setAwaitingClockPunch(null);
    soundEngine.playMove();
  }, [redoStack, sanHistory, aiThinking, config.mode, isOfficialDailyRun]);

  // Camera Cycle
  const handleCycleCamera = useCallback(() => {
    const nextIdx = (cameraPresetIdx + 1) % CAMERA_CYCLE.length;
    setCameraPresetIdx(nextIdx);
    const preset = CAMERA_CYCLE[nextIdx];
    sceneRef.current?.setCameraPreset(preset);
    if (preset === 'black') setBoard2dFlipped(true);
    else if (preset === 'white') setBoard2dFlipped(false);
  }, [cameraPresetIdx]);

  // Interactive Grounded Coach Q&A
  const handleAskCoach = useCallback(
    async (questionId: 'best' | 'threat' | 'position' | 'tactics' | 'lastMove') => {
      const labels: Record<typeof questionId, string> = {
        best: 'What should I play here?',
        threat: 'What is my opponent threatening?',
        tactics: 'Check hanging pieces and tactics.',
        lastMove: 'How good was the last move?',
        position: 'Explain this position.',
      };

      let analysis = engineAnalysis;
      if (!analysis || analysis.fen !== displayedFen) {
        setAnalyzingPosition(true);
        try {
          analysis = await engineClient.analyze(displayedFen, {
            depth: 3,
            maxTimeMs: 550,
            multiPv: 3,
            includeThreat: true,
          });
          setEngineAnalysis(analysis);
        } finally {
          setAnalyzingPosition(false);
        }
      }
      if (!analysis) return;

      const lastSan = viewPly > 0 ? sanHistory[viewPly - 1] : null;
      const ans = answerCoachQuestion(
        questionId,
        displayedFen,
        analysis,
        lastSan,
        opening?.name ?? null
      );

      setCoachMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', text: labels[questionId] },
        {
          id: `c-${Date.now() + 1}`,
          role: 'coach',
          text: ans.text,
          evalTag: ans.evalTag,
          pvLine: ans.pvLine,
        },
      ]);
    },
    [engineAnalysis, displayedFen, viewPly, sanHistory, opening]
  );

  // Run Full Post-Game Review in Web Worker
  const handleRunReview = useCallback(async () => {
    if (sanHistory.length === 0 || reviewLoading) return;
    setReviewLoading(true);
    try {
      const report = await engineClient.reviewGame(startFen, sanHistory);
      setReviewReport(report);
      // Update latest saved game accuracy if it matches current game
      setSavedGames((prev) => {
        if (prev.length === 0) return prev;
        const copy = [...prev];
        if (copy[0].movesCount === sanHistory.length) {
          copy[0] = {
            ...copy[0],
            whiteAccuracy: report.whiteAccuracy,
            blackAccuracy: report.blackAccuracy,
            blundersCount: report.counts.w.Blunder + report.counts.b.Blunder,
          };
          try {
            localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(copy));
          } catch {
            // ignore
          }
        }
        return copy;
      });
    } finally {
      setReviewLoading(false);
    }
  }, [startFen, sanHistory, reviewLoading]);

  // Import FEN or PGN
  const handleImportFenOrPgn = useCallback(
    (raw: string): string | null => {
      // Try FEN first
      try {
        const fenProbe = new Chess(raw);
        clearOpeningTimer();
        setStartFen(fenProbe.fen());
        setSanHistory([]);
        setMoveTimesMs([]);
        setViewPly(0);
        setRedoStack([]);
        setRedoTimeStack([]);
        setGameOver(null);
        setConfig((prev) => ({ ...prev, mode: 'analysis' }));
        setActivePuzzle(null);
        setActiveOpening(null);
        setIsDailyPuzzleActive(false);
        setReviewReport(null);
        setLastMoveAnim(null);
        return null;
      } catch {
        // Fallback to PGN
      }
      try {
        const pgnProbe = new Chess();
        pgnProbe.loadPgn(raw);
        const history = pgnProbe.history();
        if (history.length === 0) return 'PGN contained no valid moves.';
        clearOpeningTimer();
        setStartFen(START_FEN);
        setSanHistory(history);
        setMoveTimesMs(new Array(history.length).fill(0));
        setViewPly(history.length);
        setRedoStack([]);
        setRedoTimeStack([]);
        setGameOver(null);
        setConfig((prev) => ({ ...prev, mode: 'analysis' }));
        setActivePuzzle(null);
        setActiveOpening(null);
        setIsDailyPuzzleActive(false);
        setReviewReport(null);
        setLastMoveAnim(null);
        return null;
      } catch {
        return 'Invalid FEN or PGN format. Please verify the notation.';
      }
    },
    [clearOpeningTimer]
  );

  // Load saved local game for replay & analysis
  const handleLoadSavedGame = useCallback(
    (rec: SavedGameRecord) => {
      try {
        const probe = new Chess();
        probe.loadPgn(rec.pgn);
        const history = probe.history();
        clearOpeningTimer();
        setStartFen(START_FEN);
        setSanHistory(history);
        setMoveTimesMs(
          Array.isArray(rec.moveTimesMs) && rec.moveTimesMs.length === history.length
            ? rec.moveTimesMs
            : new Array(history.length).fill(0)
        );
        setViewPly(history.length);
        setRedoStack([]);
        setRedoTimeStack([]);
        setGameOver(null);
        setActivePuzzle(null);
        setActiveOpening(null);
        setIsDailyPuzzleActive(false);
        setConfig((prev) => ({ ...prev, mode: 'analysis' }));
        setReviewReport(null);
        setLastMoveAnim(null);
        setDrawerTab('moves');
      } catch {
        // ignore corrupted record
      }
    },
    [clearOpeningTimer]
  );

  const handleDeleteSavedGame = useCallback((id: string) => {
    setSavedGames((prev) => {
      const next = prev.filter((g) => g.id !== id);
      try {
        localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Global keyboard shortcuts (Enter/Space on title, H hide HUD, I hint, Z undo, F flip, Esc close)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (phase === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startMatch(config);
        return;
      }
      if (e.key === 'Escape') {
        if (pendingPromotion) setPendingPromotion(null);
        else if (setupOpen) setSetupOpen(false);
        else if (showGameOverModal) setShowGameOverModal(false);
        else if (drawerOpen) setDrawerOpen(false);
        else if (controlsOpen) setControlsOpen(false);
        else if (progressiveHint) setProgressiveHint(null);
        else if (selectedSquare) setSelectedSquare(null);
        return;
      }
      if (phase !== 'playing') return;
      if (e.key === ' ' && awaitingClockPunch !== null) {
        e.preventDefault();
        handlePunchClock();
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setControlsOpen((c) => !c);
      } else if (e.key === 'i' || e.key === 'I') {
        handleRequestHint();
      } else if ((e.key === 'z' || e.key === 'Z') && !e.metaKey && !e.ctrlKey) {
        handleUndo();
      } else if (e.key === 'f' || e.key === 'F') {
        handleCycleCamera();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    config,
    startMatch,
    awaitingClockPunch,
    handlePunchClock,
    pendingPromotion,
    setupOpen,
    showGameOverModal,
    drawerOpen,
    controlsOpen,
    progressiveHint,
    selectedSquare,
    handleRequestHint,
    handleUndo,
    handleCycleCamera,
  ]);

  // Derived HUD strings
  const evalWhitePct = useMemo(() => {
    const best = engineAnalysis?.bestMove;
    if (!best) return 50;
    if (best.mateIn !== null) return best.mateIn > 0 ? 96 : 4;
    const clamped = Math.max(-700, Math.min(700, best.scoreCp));
    return Math.round(50 + (clamped / 700) * 44);
  }, [engineAnalysis]);

  const evalLabel = useMemo(() => {
    const best = engineAnalysis?.bestMove;
    if (!best) return '0.0';
    return formatEvalScore(best.scoreCp, best.mateIn);
  }, [engineAnalysis]);

  const topColor: Color =
    config.mode === 'online'
      ? myOnlineColor === 'b'
        ? 'w'
        : 'b'
      : config.mode === 'opening' && activeOpening
        ? activeOpening.side === 'b'
          ? 'w'
          : 'b'
        : config.mode === 'puzzle' && activePuzzle
          ? safeCreateChess(activePuzzle.fen).turn() === 'b'
            ? 'w'
            : 'b'
          : config.mode === 'ai' && config.playerColor === 'b'
            ? 'w'
            : 'b';
  const bottomColor: Color = topColor === 'w' ? 'b' : 'w';

  const topName =
    config.mode === 'online' && activeOnlineMatch
      ? topColor === 'w'
        ? activeOnlineMatch.whiteUid
          ? `${activeOnlineMatch.whiteName} (${activeOnlineMatch.whiteRating})`
          : 'Waiting...'
        : activeOnlineMatch.blackUid
          ? `${activeOnlineMatch.blackName} (${activeOnlineMatch.blackRating})`
          : 'Waiting...'
      : config.mode === 'opening' && activeOpening
        ? `${activeOpening.eco} · ${activeOpening.name}`
        : config.mode === 'bot'
          ? `Black Bot (${DIFFICULTY_PROFILES[normalizeDifficultyId(config.botBlackDifficulty ?? 'advanced')].elo})`
          : config.mode === 'ai'
            ? `Engine ${DIFFICULTY_PROFILES[normalizeDifficultyId(config.difficulty)].elo}`
            : config.mode === 'puzzle'
              ? `${isDailyPuzzleActive ? 'Daily' : 'Puzzle'} · ${activePuzzle?.title ?? 'Tactics'}`
              : topColor === 'b'
                ? 'Black'
                : 'White';

  const bottomName =
    config.mode === 'online' && activeOnlineMatch
      ? bottomColor === 'w'
        ? `${activeOnlineMatch.whiteName} (${activeOnlineMatch.whiteRating})`
        : `${activeOnlineMatch.blackName} (${activeOnlineMatch.blackRating})`
      : config.mode === 'opening' && activeOpening
        ? `${playerProfile?.displayName || 'You'} (${activeOpening.side === 'w' ? 'White' : 'Black'})`
        : config.mode === 'bot'
          ? `White Bot (${DIFFICULTY_PROFILES[normalizeDifficultyId(config.botWhiteDifficulty ?? 'intermediate')].elo})`
          : config.mode === 'ai'
            ? `${playerProfile?.displayName || 'You'} (${bottomColor === 'w' ? 'W' : 'B'})`
            : config.mode === 'puzzle'
              ? `${displayedChess.turn() === 'w' ? 'White' : 'Black'} to move`
              : bottomColor === 'w'
                ? 'White'
                : 'Black';

  const turnColor = displayedChess.turn();
  const activeClockSide: Color = awaitingClockPunch ?? turnColor;
  const showClocks =
    (config.mode === 'online' && Boolean(activeOnlineMatch && activeOnlineMatch.initialSeconds > 0)) ||
    ((config.mode === 'ai' || config.mode === 'local' || config.mode === 'bot') &&
      activeTimeControl.initialSeconds > 0);
  const showTouchClockDock =
    Boolean(config.touchClockMode) &&
    (config.mode === 'local' || config.mode === 'ai' || config.mode === 'bot') &&
    activeTimeControl.initialSeconds > 0 &&
    !gameOver;
  const incomingOnlineDrawOffer =
    config.mode === 'online' &&
    activeOnlineMatch?.status === 'active' &&
    Boolean(activeOnlineMatch.drawOfferBy) &&
    Boolean(myOnlineColor) &&
    activeOnlineMatch.drawOfferBy !== myOnlineColor;

  const openInspectorTab = (tab: DrawerTab) => {
    soundEngine.playUiClick();
    if (drawerOpen && drawerTab === tab) {
      setDrawerOpen(false);
    } else {
      setControlsOpen(false);
      setDrawerTab(tab);
      setDrawerOpen(true);
    }
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0B0C10] text-[#F4F1EA] select-none">
      {/* Isolated 3D WebGL Viewport Container (always mounted; zero teardown on HUD state changes) */}
      <div
        ref={canvasMountRef}
        className={`absolute inset-0 w-full h-full ${viewDim === '2d' && phase === 'playing' ? 'hidden' : 'block'}`}
      />

      {/* Seamless Mid-Game 2D Board Mode */}
      {phase === 'playing' && viewDim === '2d' && (
        <div className="absolute inset-0 z-10 bg-[#0E1016]">
          <Board2D
            fen={displayedFen}
            flipped={board2dFlipped}
            theme={theme}
            showCoordinates={showCoordinates}
            boardScale={boardScale}
            selectedSquare={selectedSquare}
            legalTargets={legalTargets}
            captureTargets={captureTargets}
            lastMove={lastMoveSquares}
            checkSquare={checkSquare}
            hintOriginSquare={progressiveHint && progressiveHint.level >= 2 ? progressiveHint.from : null}
            hintTargetSquare={progressiveHint && progressiveHint.level >= 3 ? progressiveHint.to : null}
            arrows={visualArrows}
            ghostPiece={ghostPiece}
            threatOverlay={threatOverlay}
            showThreatMap={showThreatMap}
            reviewMode={isReviewMode}
            onSquareClick={handleSquareClick}
            onBackgroundDoubleTap={handleToggleControlsPopup}
          />
        </div>
      )}

      {/* Title Screen Shell over Live 3D Showcase */}
      {phase === 'title' && (
        <TitleOverlay
          hasSavedGame={Boolean(savedActiveSnapshot)}
          playerName={playerProfile?.displayName || localIdentity.displayName}
          playerRating={playerProfile?.rating ?? localSummary.estimatedRating}
          isSignedIn={Boolean(authUser?.emailVerified)}
          audioMuted={audioSettings.masterMuted}
          onStartPrimary={() => startMatch(config)}
          onResumeSaved={handleResumeSaved}
          onOpenProfile={() => {
            setPhase('playing');
            setOnlineSubView('profile');
            setDrawerTab('online');
            setDrawerOpen(true);
          }}
          onToggleAudio={() => {
            const next = { ...audioSettings, masterMuted: !audioSettings.masterMuted };
            soundEngine.setSettings(next);
            setAudioSettings(next);
          }}
          onOpenSettings={() => {
            setPhase('playing');
            setDrawerTab('settings');
            setDrawerOpen(true);
          }}
          onQuickMode={(mode) => {
            if (mode === 'online') {
              setPhase('playing');
              setOnlineSubView('play');
              setDrawerTab('online');
              setDrawerOpen(true);
            } else if (mode === 'opening') {
              startOpeningPractice(OPENING_REPERTOIRE[0]);
              setAcademySubTab('openings');
              setDrawerTab('academy');
              setDrawerOpen(true);
            } else if (mode === 'puzzle') {
              handleStartDailyPuzzle();
            } else {
              startMatch({ ...config, mode });
            }
          }}
        />
      )}

      {/* Distraction-Free Ultra-Minimal Gameplay HUD (Controls auto-hide during play; double-tap outside board to pop up) */}
      {phase === 'playing' && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-1.5 sm:p-2">
          {/* TOP EDGE MICRO CLUSTER */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-1.5">
              {/* Top-Left: Ultra-Compact Single-Line Opponent & Engine Micro Strip */}
              <div
                onClick={handleMicroStripTap}
                title="Double-tap for controls"
                className="pointer-events-auto inline-flex items-center gap-1.5 bg-[#101219]/78 border border-white/10 rounded-md px-2 py-1 text-[10px] sm:text-[11px] max-w-[64vw] sm:max-w-[320px] cursor-pointer"
              >
                <span
                  className={`w-2 h-2 rounded-[2px] border shrink-0 ${
                    topColor === 'w'
                      ? 'bg-[#F4EFE3] border-white/40'
                      : 'bg-[#1F222B] border-[#D4A359]/70'
                  }`}
                />
                <span className="font-medium text-[#E8E4DA] truncate max-w-[84px] sm:max-w-[130px]">
                  {topName}
                </span>

                {showClocks && (
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono-tabular text-[10px] sm:text-[11px] font-semibold shrink-0 leading-none ${
                      activeClockSide === topColor && !gameOver
                        ? 'bg-[#D4A359] text-[#111216]'
                        : 'bg-[#181B24] text-[#B8B4A9]'
                    }`}
                  >
                    {formatClock(clocks[topColor])}
                  </span>
                )}

                {config.mode === 'bot' && !gameOver && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      soundEngine.playUiClick();
                      setBotPaused((p) => !p);
                    }}
                    title={botPaused ? 'Resume Bot Match' : 'Pause Bot Match'}
                    className="inline-flex items-center gap-0.5 pl-1 border-l border-white/10 text-[#D4A359] hover:text-[#F4F1EA] cursor-pointer shrink-0"
                  >
                    {botPaused ? (
                      <Play className="w-3 h-3 fill-current" />
                    ) : (
                      <Pause className="w-3 h-3" />
                    )}
                    <span className="text-[10px] font-semibold">
                      {botPaused ? 'Resume' : 'Pause'}
                    </span>
                  </button>
                )}

                {!hideEngineAssist ? (
                  <span className="inline-flex items-center gap-1 pl-1 border-l border-white/10 shrink-0">
                    <span className="hidden sm:block w-8 h-1 rounded-full bg-[#242834] overflow-hidden">
                      <span
                        className="block h-full bg-[#EAE4D7] transition-all duration-300"
                        style={{ width: `${evalWhitePct}%` }}
                      />
                    </span>
                    <span className="font-mono-tabular text-[10px] text-[#B8B4A9]">
                      {aiThinking ? '…' : evalLabel}
                    </span>
                  </span>
                ) : isLiveOnlineMatch ? (
                  <span className="pl-1 border-l border-white/10 text-[10px] text-[#D4A359] font-mono-tabular shrink-0">
                    {activeOnlineMatch?.status === 'waiting'
                      ? activeOnlineMatch.roomCode
                      : turnColor === myOnlineColor
                        ? 'Your turn'
                        : 'Wait'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 pl-1 border-l border-white/10 font-mono-tabular text-[10px] text-[#E8C884] shrink-0">
                    <Clock className="w-2.5 h-2.5 text-[#D4A359]" />
                    {formatSolveDuration(
                      myDailySolve?.solveTimeMs ??
                        localDailySolve?.solveTimeMs ??
                        dailyElapsedMs
                    )}
                  </span>
                )}

                {config.mode === 'opening' && activeOpening && (
                  <span className="pl-1 border-l border-white/10 font-mono-tabular text-[10px] text-[#D4A359] shrink-0">
                    {Math.min(openingStepIdx, activeOpening.steps.length)}/{activeOpening.steps.length}
                  </span>
                )}

                {isViewingHistory && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setViewPly(sanHistory.length);
                    }}
                    className="pl-1 border-l border-white/10 text-[#D4A359] font-semibold hover:underline shrink-0 cursor-pointer"
                  >
                    Live
                  </button>
                )}
              </div>

              {/* Top-Right: Discreet Micro Trigger (hidden state) OR Compact Utilities (popped-up state) */}
              {!controlsOpen ? (
                <div className="pointer-events-auto flex items-center gap-1 shrink-0">
                  {config.mode === 'online' &&
                    activeOnlineMatch &&
                    (activeOnlineMatch.status === 'active' ||
                      activeOnlineMatch.status === 'finished') && (
                      <button
                        type="button"
                        onClick={() => openInspectorTab('online')}
                        title="Open Ranked Match Chat"
                        aria-label="Open Ranked Match Chat"
                        className="relative inline-flex items-center gap-1 bg-[#101219]/78 hover:bg-[#101219]/95 border border-white/10 rounded-md px-2 py-1 text-[10px] sm:text-[11px] text-[#E8C884] hover:text-[#F4F1EA] transition-colors cursor-pointer"
                      >
                        <MessageSquare className="w-3 h-3 text-[#D4A359]" />
                        <span className="hidden sm:inline">Chat</span>
                        {unreadChatCount > 0 && (
                          <span className="px-1 rounded-full bg-[#D4A359] text-[#111216] text-[9px] font-bold leading-tight">
                            {unreadChatCount}
                          </span>
                        )}
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={handleToggleControlsPopup}
                    title="Open controls (or double-tap outside board / press H)"
                    aria-label="Open controls"
                    className="hud-trigger-fade inline-flex items-center gap-1.5 bg-[#101219]/78 hover:bg-[#101219]/95 border border-white/10 rounded-md px-2 py-1 text-[10px] sm:text-[11px] text-[#C8C4BA] hover:text-[#F4F1EA] transition-colors cursor-pointer shrink-0"
                  >
                    {showClocks ? (
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono-tabular text-[10px] sm:text-[11px] font-semibold leading-none ${
                          activeClockSide === bottomColor && !gameOver
                            ? 'bg-[#D4A359] text-[#111216]'
                            : 'bg-[#181B24] text-[#B8B4A9]'
                        }`}
                      >
                        {formatClock(clocks[bottomColor])}
                      </span>
                    ) : (
                      <span
                        className={`w-2 h-2 rounded-[2px] border shrink-0 ${
                          turnColor === 'w'
                            ? 'bg-[#F4EFE3] border-white/40'
                            : 'bg-[#1F222B] border-[#D4A359]/70'
                        }`}
                      />
                    )}
                    {checkSquare && !gameOver && (
                      <span className="text-red-400 font-semibold">Check</span>
                    )}
                    <SlidersHorizontal className="w-3 h-3 text-[#D4A359]" />
                  </button>
                </div>
              ) : (
                <div className="hud-reveal-down pointer-events-auto flex items-center gap-1 bg-[#101219]/94 border border-[#D4A359]/30 rounded-md p-1 shadow-lg">
                  <button
                    type="button"
                    onClick={() => setViewDim((d) => (d === '3d' ? '2d' : '3d'))}
                    title="Switch between 3D and 2D Board"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#181B25] hover:bg-[#222634] text-[11px] font-medium text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {viewDim === '3d' ? (
                      <>
                        <Grid2X2 className="w-3 h-3 text-[#D4A359]" />
                        <span>2D</span>
                      </>
                    ) : (
                      <>
                        <Box className="w-3 h-3 text-[#D4A359]" />
                        <span>3D</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openInspectorTab('online')}
                    title={
                      authUser && playerProfile
                        ? `${playerProfile.displayName} · ${playerProfile.rating} ELO`
                        : 'Online Multiplayer & Rankings'
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#181B25] hover:bg-[#222634] text-[11px] font-medium text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {authUser && playerProfile ? (
                      <>
                        {playerProfile.photoURL ? (
                          <img
                            src={playerProfile.photoURL}
                            alt={playerProfile.displayName}
                            referrerPolicy="no-referrer"
                            className="w-3.5 h-3.5 rounded-full object-cover"
                          />
                        ) : (
                          <Globe className="w-3 h-3 text-[#D4A359]" />
                        )}
                        <span className="font-mono-tabular text-[#D4A359] font-semibold">
                          {playerProfile.rating}
                        </span>
                      </>
                    ) : (
                      <>
                        <Globe className="w-3 h-3 text-[#D4A359]" />
                        <span className="hidden sm:inline">Online</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...audioSettings, masterMuted: !audioSettings.masterMuted };
                      soundEngine.setSettings(next);
                      setAudioSettings(next);
                      if (!next.masterMuted) soundEngine.playUiClick();
                    }}
                    aria-label={audioSettings.masterMuted ? 'Unmute audio' : 'Mute audio'}
                    title={audioSettings.masterMuted ? 'Unmute audio' : 'Mute audio'}
                    className="p-1 rounded text-[#C8C4BA] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer"
                  >
                    {audioSettings.masterMuted ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openInspectorTab('settings')}
                    aria-label="Audio and studio settings"
                    title="Settings"
                    className="p-1 rounded text-[#C8C4BA] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setControlsOpen(false);
                      setSetupOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setControlsOpen(false)}
                    aria-label="Hide controls"
                    title="Hide controls"
                    className="p-1 rounded text-[#9C9990] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Ultra-Slim Contextual Mode Alerts (Only shown when actionable or popped up) */}
            <div className="flex flex-col items-center gap-1.5">
              {timeoutBanner && gameOver && (
                <div className="hud-reveal-down pointer-events-auto w-full max-w-[min(560px,95vw)] bg-[#141722]/96 border border-red-400/45 rounded-xl px-3 py-2 shadow-2xl flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <Clock className="w-4 h-4 text-red-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-[#F4F1EA]">
                        {timeoutBanner.timedOutColor === 'w' ? 'White' : 'Black'}{' '}
                        {timeoutBanner.awaitingTapOut ? 'Tap-Out Timed Out' : 'Timed Out'} ·{' '}
                        <span className="text-[#D4A359]">
                          Total {formatMoveDurationMs(timeoutBanner.totalMatchMs)}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#B8B4A9] font-mono-tabular">
                        {timeoutBanner.movesPlayed} moves · W {formatMoveDurationMs(timeoutBanner.whiteTotalMs)} · B{' '}
                        {formatMoveDurationMs(timeoutBanner.blackTotalMs)} · Opp left{' '}
                        {formatClock(timeoutBanner.opponentRemainingSec)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowGameOverModal(true)}
                      className="px-2 py-1 rounded bg-[#D4A359] text-[#111216] font-semibold text-[10px] cursor-pointer"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => setTimeoutBanner(null)}
                      aria-label="Dismiss timeout notification"
                      className="p-1 rounded text-[#9C9990] hover:text-[#F4F1EA] hover:bg-white/10 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {config.mode === 'online' && activeOnlineMatch?.status === 'waiting' && (
                <div className="pointer-events-auto inline-flex items-center gap-2 bg-[#101219]/90 border border-[#D4A359]/40 rounded-md px-2.5 py-1 text-[11px]">
                  <span className="text-[#B8B4A9]">Room</span>
                  <span className="font-mono-tabular font-semibold tracking-wider text-[#F4F1EA]">
                    {activeOnlineMatch.roomCode}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(activeOnlineMatch.roomCode);
                        setCopiedRoomCode(true);
                        window.setTimeout(() => setCopiedRoomCode(false), 1800);
                      } catch {
                        // ignore clipboard errors
                      }
                    }}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/15 text-[#F4F1EA] cursor-pointer"
                  >
                    {copiedRoomCode ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedRoomCode ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}

              {config.mode === 'opening' &&
                activeOpening &&
                (controlsOpen || openingStatus === 'wrong' || openingStatus === 'completed') && (
                  <div className="hud-reveal-down pointer-events-auto inline-flex items-center gap-2 bg-[#101219]/90 border border-[#D4A359]/40 rounded-md px-2.5 py-1 text-[11px] max-w-[94vw] sm:max-w-[500px]">
                    <GraduationCap className="w-3.5 h-3.5 text-[#D4A359] shrink-0" />
                    <span
                      className={`truncate ${
                        openingStatus === 'wrong'
                          ? 'text-red-400'
                          : openingStatus === 'completed'
                            ? 'text-emerald-400 font-medium'
                            : 'text-[#D6D2C9]'
                      }`}
                    >
                      {openingFeedback}
                    </span>
                    <button
                      type="button"
                      onClick={handleRestartOpeningPractice}
                      className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/15 text-[#F4F1EA] cursor-pointer shrink-0"
                    >
                      Restart
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setControlsOpen(false);
                        setAcademySubTab('openings');
                        setDrawerTab('academy');
                        setDrawerOpen(true);
                      }}
                      className="px-2 py-0.5 rounded bg-[#D4A359] text-[#111216] font-semibold cursor-pointer shrink-0"
                    >
                      Lines
                    </button>
                  </div>
                )}

              {config.mode === 'puzzle' &&
                activePuzzle &&
                (controlsOpen || puzzleStatus === 'wrong' || puzzleStatus === 'solved') && (
                  <div className="hud-reveal-down pointer-events-auto inline-flex items-center gap-2 bg-[#101219]/90 border border-[#D4A359]/40 rounded-md px-2.5 py-1 text-[11px]">
                    {isDailyPuzzleActive ? (
                      <>
                        <Flame className="w-3.5 h-3.5 text-[#D4A359] shrink-0" />
                        <span className="font-medium text-[#F4F1EA] truncate max-w-[140px] sm:max-w-none">
                          {activePuzzle.title}
                        </span>
                        {(() => {
                          const diff = getPuzzleDifficulty(activePuzzle);
                          return (
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[9px] font-semibold uppercase tracking-wide shrink-0 ${diff.badgeClass}`}
                            >
                              {diff.level}
                            </span>
                          );
                        })()}
                        {puzzleStatus === 'wrong' && (
                          <span className="text-red-400 font-medium">Try again</span>
                        )}
                        {(puzzleStatus === 'solved' || myDailySolve || localDailySolve) && (
                          <button
                            type="button"
                            onClick={() => {
                              setControlsOpen(false);
                              setAcademySubTab('daily');
                              setDrawerTab('academy');
                              setDrawerOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500 text-[#0B0C10] font-semibold cursor-pointer shrink-0"
                          >
                            <Trophy className="w-3 h-3" />
                            Ranks
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="font-medium text-[#F4F1EA] truncate max-w-[140px] sm:max-w-none">
                          {activePuzzle.title}
                        </span>
                        {puzzleStatus === 'wrong' && (
                          <span className="text-red-400 font-medium">Try again</span>
                        )}
                        {puzzleStatus === 'solved' && (
                          <button
                            type="button"
                            onClick={() => {
                              const idx = CURATED_PUZZLES.findIndex((p) => p.id === activePuzzle.id);
                              const next = CURATED_PUZZLES[(idx + 1) % CURATED_PUZZLES.length];
                              startMatch({ ...config, mode: 'puzzle' }, next);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500 text-[#0B0C10] font-semibold cursor-pointer shrink-0"
                          >
                            Next
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
            </div>
          </div>

          {/* BOTTOM EDGE: MICRO HANDLE (DEFAULT HIDDEN) OR COMPACT POPUP CONTROLS */}
          <div className="flex flex-col items-center gap-1.5">
            {/* Compact Progressive Hint Strip (only when explicitly requested) */}
            {progressiveHint && (
              <div className="pointer-events-auto w-full max-w-[min(640px,95vw)] bg-[#101219]/94 border border-[#D4A359]/45 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2 shadow-xl">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[10px] text-[#D4A359] font-medium">
                    <Lightbulb className="w-3 h-3 shrink-0" />
                    <span>
                      L{progressiveHint.level}/5 · {progressiveHint.tacticTag}
                    </span>
                    <span className="font-mono-tabular text-emerald-400">
                      {progressiveHint.scoreLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#F4F1EA] mt-0.5 leading-snug">
                    {progressiveHint.level === 1 && progressiveHint.zoneText}
                    {progressiveHint.level === 2 && progressiveHint.pieceText}
                    {progressiveHint.level === 3 && progressiveHint.targetSquareText}
                    {progressiveHint.level === 4 && progressiveHint.tacticalIdeaText}
                    {progressiveHint.level === 5 && progressiveHint.fullMoveText}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {progressiveHint.level < 5 && (
                    <button
                      type="button"
                      onClick={() => handleRequestHint()}
                      className="px-2 py-1 rounded bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      L{progressiveHint.level + 1}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setProgressiveHint(null)}
                    aria-label="Dismiss hint"
                    className="p-1 rounded text-[#9C9990] hover:text-[#F4F1EA] hover:bg-white/8 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Incoming Online Draw Offer Prompt */}
            {incomingOnlineDrawOffer && activeOnlineMatch && (
              <div className="pointer-events-auto flex items-center gap-2 bg-[#141720]/95 border border-[#D4A359]/50 rounded-md px-3 py-1.5 text-[11px]">
                <span className="text-[#F4F1EA]">Draw offer</span>
                <button
                  type="button"
                  onClick={() => {
                    finishOnlineMatch({
                      match: activeOnlineMatch,
                      winner: 'draw',
                      reason: 'Draw by Agreement',
                      whiteClockSec: clocks.w,
                      blackClockSec: clocks.b,
                    }).catch(() => {});
                  }}
                  className="px-2 py-0.5 rounded bg-[#D4A359] text-[#111216] font-semibold cursor-pointer"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateDrawOffer(activeOnlineMatch, '').catch(() => {});
                  }}
                  className="px-2 py-0.5 rounded bg-white/10 text-[#E6E2D8] cursor-pointer"
                >
                  Decline
                </button>
              </div>
            )}

            {/* Inline Resign / Draw Confirmation */}
            {confirmAction && (
              <div className="pointer-events-auto flex items-center gap-2 bg-[#141720]/95 border border-red-400/40 rounded-md px-3 py-1.5 text-[11px]">
                <span className="text-[#F4F1EA]">
                  {confirmAction === 'resign' ? 'Resign match?' : 'Offer / agree draw?'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (config.mode === 'online' && activeOnlineMatch && myOnlineColor) {
                      if (confirmAction === 'draw') {
                        updateDrawOffer(activeOnlineMatch, myOnlineColor).catch(() => {});
                      } else {
                        finishOnlineMatch({
                          match: activeOnlineMatch,
                          winner: myOnlineColor === 'w' ? 'b' : 'w',
                          reason: 'Resignation',
                          whiteClockSec: clocks.w,
                          blackClockSec: clocks.b,
                        }).catch(() => {});
                      }
                      setConfirmAction(null);
                      setControlsOpen(false);
                      return;
                    }
                    const over: GameOverState =
                      confirmAction === 'draw'
                        ? { winner: 'draw', resultCode: '1/2-1/2', reason: 'Draw by Agreement' }
                        : {
                            winner: turnColor === 'w' ? 'b' : 'w',
                            resultCode: turnColor === 'w' ? '0-1' : '1-0',
                            reason: 'Resignation',
                          };
                    setGameOver(over);
                    setShowGameOverModal(true);
                    setConfirmAction(null);
                    setControlsOpen(false);
                    soundEngine.playGameOver(false);
                    recordFinishedGame(over, sanHistory, liveChess.fen(), liveChess.pgn());
                  }}
                  className="px-2 py-0.5 rounded bg-red-500 text-white font-semibold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="px-2 py-0.5 rounded bg-white/10 text-[#E6E2D8] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            {/* Touch Chess Clock Dock (Tactile OTB Timer Clock to touch after moving) */}
            {showTouchClockDock && (
              <div className="pointer-events-auto flex flex-col items-center gap-1">
                <div className="flex items-center gap-1.5 bg-[#101219]/92 border border-white/12 rounded-xl p-1 shadow-xl">
                  {(['w', 'b'] as const).map((side) => {
                    const needsPunch = awaitingClockPunch === side;
                    const isTicking = activeClockSide === side && sanHistory.length > 0;
                    const label =
                      config.mode === 'ai'
                        ? side === config.playerColor
                          ? 'You'
                          : 'Bot'
                        : config.mode === 'bot'
                          ? side === 'w'
                            ? 'Bot W'
                            : 'Bot B'
                          : side === 'w'
                            ? 'White'
                            : 'Black';
                    return (
                      <button
                        key={`touch-clock-${side}`}
                        type="button"
                        disabled={!needsPunch}
                        onClick={() => handlePunchClock(side)}
                        title={
                          needsPunch
                            ? `Tap to stop ${label}'s clock & pass turn (Space)`
                            : `${label} clock`
                        }
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border transition-all ${
                          needsPunch
                            ? 'bg-[#D4A359] border-[#F2C97D] text-[#111216] font-bold cursor-pointer animate-pulse shadow-md'
                            : isTicking
                              ? 'bg-[#1B2030] border-[#D4A359]/45 text-[#F4F1EA]'
                              : 'bg-[#141722] border-white/8 text-[#9C9990] opacity-80'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-[2px] border shrink-0 ${
                            side === 'w'
                              ? 'bg-[#F4EFE3] border-black/30'
                              : 'bg-[#1F222B] border-[#D4A359]/80'
                          }`}
                        />
                        <span className="text-[11px] font-medium">{label}</span>
                        <span className="font-mono-tabular text-xs font-bold">
                          {formatClock(clocks[side])}
                        </span>
                        {needsPunch ? (
                          <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold bg-[#111216]/15 px-1.5 py-0.5 rounded">
                            <Hand className="w-3 h-3" />
                            Tap{turnElapsedSec > 0 ? ` · ${formatClock(turnElapsedSec)}` : ''}
                          </span>
                        ) : (
                          isTicking &&
                          turnElapsedSec > 0 && (
                            <span className="text-[9px] font-mono-tabular text-[#D4A359]/85">
                              +{formatClock(turnElapsedSec)}
                            </span>
                          )
                        )}
                      </button>
                    );
                  })}

                  {(config.mode === 'ai' || config.mode === 'bot') && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        const currentAuto = config.autoPunchBotClock !== false;
                        const nextAuto = !currentAuto;
                        setConfig((prev) => ({
                          ...prev,
                          autoPunchBotClock: nextAuto,
                          botClockPolicyV2: true,
                        }));
                        if (
                          nextAuto &&
                          awaitingClockPunch !== null &&
                          (config.mode === 'bot' || awaitingClockPunch !== config.playerColor)
                        ) {
                          handlePunchClock(awaitingClockPunch);
                        }
                      }}
                      title={
                        config.autoPunchBotClock !== false
                          ? 'Bot auto-taps its clock immediately (tap to switch to manual tap)'
                          : 'Manual Bot tap active (tap to enable instant auto-tap)'
                      }
                      className={`px-2 py-2 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                        config.autoPunchBotClock !== false
                          ? 'bg-[#D4A359]/20 border-[#D4A359] text-[#E8C884]'
                          : 'bg-[#141722] border-white/10 text-[#9C9990] hover:text-[#F4F1EA]'
                      }`}
                    >
                      {config.autoPunchBotClock !== false ? 'Bot Auto-Tap' : 'Bot Manual'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* One-Time Auto-Fading Gesture Tip */}
            {showGestureTip && !controlsOpen && (
              <div className="text-[10px] text-[#C8C4BA] bg-[#101219]/85 border border-white/10 rounded-md px-2.5 py-0.5">
                Double-tap outside board for controls
              </div>
            )}

            {/* Highlighted Bottom Studio Dock OR Compact Floating Controls Popup */}
            {!controlsOpen ? (
              <StudioActionBar
                onNewGame={() => {
                  soundEngine.playUiClick();
                  setSetupOpen(true);
                }}
                onOpenOnline={() => {
                  soundEngine.playUiClick();
                  setOnlineSubView('play');
                  setDrawerTab('online');
                  setDrawerOpen(true);
                }}
                onOpenProfile={() => {
                  soundEngine.playUiClick();
                  setOnlineSubView('profile');
                  setDrawerTab('online');
                  setDrawerOpen(true);
                }}
                onRequestHint={() => {
                  soundEngine.playUiClick();
                  handleRequestHint();
                }}
                onUndo={() => {
                  soundEngine.playUiClick();
                  handleUndo();
                }}
                onOpenMoves={() => {
                  soundEngine.playUiClick();
                  setDrawerTab('moves');
                  setDrawerOpen(true);
                }}
                onOpenVoiceAudio={() => {
                  soundEngine.playUiClick();
                  setDrawerTab('settings');
                  setDrawerOpen(true);
                }}
                onToggleControls={handleToggleControlsPopup}
                hintDisabled={Boolean(
                  gameOver ||
                    isViewingHistory ||
                    isLiveOnlineMatch ||
                    (isOfficialDailyRun && puzzleStatus !== 'solved')
                )}
                undoDisabled={Boolean(
                  sanHistory.length === 0 ||
                    aiThinking ||
                    config.mode === 'online' ||
                    config.mode === 'opening' ||
                    isOfficialDailyRun
                )}
                hasActiveHint={Boolean(progressiveHint)}
                audioMuted={audioSettings.masterMuted}
                voiceEnabled={audioSettings.voiceEnabled}
                isOnlineActive={
                  config.mode === 'online' && activeOnlineMatch?.status === 'active'
                }
                isSignedIn={Boolean(authUser?.emailVerified)}
              />
            ) : (
              <div className="hud-reveal-down pointer-events-auto w-full max-w-[min(780px,96vw)] bg-[#101219]/96 border border-[#D4A359]/30 rounded-xl px-2.5 py-2 shadow-2xl flex flex-col gap-1.5">
                {/* Compact Popup Header: Player Status + Captured + Tiny Hide */}
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/8">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-[2px] border shrink-0 ${
                        bottomColor === 'w'
                          ? 'bg-[#F4EFE3] border-white/40'
                          : 'bg-[#1F222B] border-[#D4A359]/70'
                      }`}
                    />
                    <span className="text-[11px] font-semibold text-[#F4F1EA] truncate">
                      {bottomName}
                    </span>
                    <span className="text-[10px] text-[#9C9990] whitespace-nowrap">
                      ·{' '}
                      {gameOver
                        ? `${gameOver.reason}`
                        : checkSquare
                          ? 'Check'
                          : `${turnColor === 'w' ? 'White' : 'Black'} turn`}
                    </span>
                    {showClocks && (
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono-tabular text-[11px] font-semibold shrink-0 leading-none ${
                          activeClockSide === bottomColor && !gameOver
                            ? 'bg-[#D4A359] text-[#111216]'
                            : 'bg-[#181B24] text-[#B8B4A9]'
                        }`}
                      >
                        {formatClock(clocks[bottomColor])}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="hidden sm:flex items-center gap-0.5">
                      {(topColor === 'w' ? capturedByWhite : capturedByBlack)
                        .slice(0, 6)
                        .map((t, i) => (
                          <div key={`${t}-${i}`} className="w-3 h-3 opacity-85">
                            <ChessPieceSVG type={t} color={topColor === 'w' ? 'b' : 'w'} />
                          </div>
                        ))}
                      {materialDiff !== 0 && (
                        <span className="text-[10px] font-mono-tabular text-[#D4A359] ml-0.5">
                          {materialDiff > 0 ? `+${materialDiff}W` : `+${Math.abs(materialDiff)}B`}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setControlsOpen(false)}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/8 hover:bg-white/15 text-[10px] text-[#B8B4A9] hover:text-[#F4F1EA] cursor-pointer whitespace-nowrap"
                    >
                      <ChevronDown className="w-3 h-3 text-[#D4A359]" />
                      <span>Hide</span>
                    </button>
                  </div>
                </div>

                {/* Compact Popup Controls Row */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        handleRequestHint();
                        setControlsOpen(false);
                      }}
                      disabled={
                        Boolean(gameOver) ||
                        isViewingHistory ||
                        isLiveOnlineMatch ||
                        (isOfficialDailyRun && puzzleStatus !== 'solved')
                      }
                      title="Hint (I)"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#D4A359]/18 hover:bg-[#D4A359]/28 border border-[#D4A359]/45 text-[11px] font-semibold text-[#E8C884] disabled:opacity-35 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Lightbulb className="w-3 h-3" />
                      <span>Hint{progressiveHint ? ` L${progressiveHint.level}` : ''}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={
                        sanHistory.length === 0 ||
                        aiThinking ||
                        config.mode === 'online' ||
                        config.mode === 'opening' ||
                        isOfficialDailyRun
                      }
                      title="Undo (Z)"
                      aria-label="Undo move"
                      className="p-1.5 rounded-md text-[#C8C4BA] hover:text-[#F4F1EA] hover:bg-white/8 disabled:opacity-30 transition-colors cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={handleRedo}
                      disabled={
                        redoStack.length === 0 ||
                        aiThinking ||
                        config.mode === 'online' ||
                        config.mode === 'opening' ||
                        isOfficialDailyRun
                      }
                      title="Redo"
                      aria-label="Redo move"
                      className="p-1.5 rounded-md text-[#C8C4BA] hover:text-[#F4F1EA] hover:bg-white/8 disabled:opacity-30 transition-colors cursor-pointer"
                    >
                      <Redo2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={handleCycleCamera}
                      title="Cycle 3D camera (F)"
                      className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[11px] text-[#C8C4BA] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="w-3 h-3" />
                      <span className="hidden sm:inline capitalize">{CAMERA_CYCLE[cameraPresetIdx]}</span>
                    </button>

                    {viewDim === '3d' && (
                      <button
                        type="button"
                        onClick={() => setCameraLocked((l) => !l)}
                        title={cameraLocked ? 'Unlock orbit' : 'Lock camera'}
                        aria-label={cameraLocked ? 'Unlock camera orbit' : 'Lock camera view'}
                        className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                          cameraLocked
                            ? 'text-[#D4A359] bg-[#D4A359]/15'
                            : 'text-[#C8C4BA] hover:text-[#F4F1EA] hover:bg-white/8'
                        }`}
                      >
                        {cameraLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      </button>
                    )}

                    {/* Compact Board Theme Swatches */}
                    <div className="flex items-center gap-1 px-1 py-0.5 rounded-md bg-[#171A24] border border-white/8">
                      {BOARD_THEMES.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTheme(t.id)}
                          title={t.label}
                          aria-label={`Select ${t.label} theme`}
                          className={`w-4 h-4 rounded overflow-hidden border transition-transform cursor-pointer ${
                            theme === t.id
                              ? 'border-[#D4A359] scale-110'
                              : 'border-white/20 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <div className="w-full h-full grid grid-cols-2">
                            <span style={{ backgroundColor: t.swatchLight }} />
                            <span style={{ backgroundColor: t.swatchDark }} />
                          </div>
                        </button>
                      ))}
                    </div>

                    {/* Quick Mobile/Portrait Board Size Stepper */}
                    <div className="flex items-center gap-0.5 px-1 py-0.5 rounded-md bg-[#171A24] border border-white/8">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setBoardScale((s) => Math.max(0.65, Math.round((s - 0.05) * 100) / 100));
                        }}
                        disabled={boardScale <= 0.65}
                        title="Shrink board size"
                        aria-label="Shrink board size"
                        className="p-0.5 rounded text-[#C8C4BA] hover:text-[#F4F1EA] hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-[10px] font-mono-tabular text-[#D4A359] px-1 min-w-[30px] text-center">
                        {Math.round(boardScale * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setBoardScale((s) => Math.min(1.0, Math.round((s + 0.05) * 100) / 100));
                        }}
                        disabled={boardScale >= 1.0}
                        title="Enlarge board size"
                        aria-label="Enlarge board size"
                        className="p-0.5 rounded text-[#C8C4BA] hover:text-[#F4F1EA] hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    {!gameOver &&
                      ((config.mode === 'online' && activeOnlineMatch?.status === 'active') ||
                        ((config.mode === 'ai' || config.mode === 'local') && sanHistory.length > 0)) && (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmAction('draw')}
                            title="Offer Draw"
                            aria-label="Offer Draw"
                            className="p-1.5 rounded-md text-[#9C9990] hover:text-[#F4F1EA] hover:bg-white/8 cursor-pointer"
                          >
                            <Handshake className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmAction('resign')}
                            title="Resign"
                            aria-label="Resign Match"
                            className="p-1.5 rounded-md text-[#9C9990] hover:text-red-400 hover:bg-white/8 cursor-pointer"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                    {gameOver && (
                      <button
                        type="button"
                        onClick={() => {
                          setControlsOpen(false);
                          if (config.mode === 'online') {
                            setShowGameOverModal(false);
                            setDrawerTab('online');
                            setDrawerOpen(true);
                          } else {
                            startMatch(config);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#D4A359] text-[#111216] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        {config.mode === 'online' ? 'Lobby' : 'Rematch'}
                      </button>
                    )}
                  </div>

                  {/* Compact Studio Drawer Triggers */}
                  <div className="flex items-center gap-0.5 bg-[#171A24] p-0.5 rounded-md">
                    {(
                      [
                        { id: 'online', label: 'Online', icon: Globe },
                        { id: 'coach', label: 'Coach', icon: Sparkles },
                        { id: 'moves', label: 'Moves', icon: BookOpen },
                        { id: 'review', label: 'Review', icon: BarChart3 },
                        { id: 'academy', label: 'Academy', icon: Puzzle },
                      ] as const
                    ).map((item) => {
                      const Icon = item.icon;
                      const isActive = drawerOpen && drawerTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openInspectorTab(item.id)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            isActive
                              ? 'bg-[#D4A359] text-[#111216] font-semibold'
                              : 'text-[#C8C4BA] hover:text-[#F4F1EA]'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span className="hidden sm:inline">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* On-Demand Studio Inspector Drawer */}
      <InspectorDrawer
        open={drawerOpen}
        activeTab={drawerTab}
        onTabChange={(tab) => {
          soundEngine.playUiClick();
          setDrawerTab(tab);
        }}
        onClose={() => {
          soundEngine.playUiClick();
          setDrawerOpen(false);
        }}
        engineAnalysis={hideEngineAssist ? null : engineAnalysis}
        analyzingPosition={hideEngineAssist ? false : analyzingPosition}
        progressiveHint={hideEngineAssist ? null : progressiveHint}
        onRequestHintLevel={(lvl) => handleRequestHint(lvl)}
        onClearHint={() => setProgressiveHint(null)}
        showThreatMap={hideEngineAssist ? false : showThreatMap}
        onToggleThreatMap={() => {
          if (!hideEngineAssist) setShowThreatMap((v) => !v);
        }}
        showThreatArrow={hideEngineAssist ? false : showThreatArrow}
        onToggleThreatArrow={() => {
          if (!hideEngineAssist) setShowThreatArrow((v) => !v);
        }}
        showCandidateArrows={hideEngineAssist ? false : showCandidateArrows}
        onToggleCandidateArrows={() => {
          if (!hideEngineAssist) setShowCandidateArrows((v) => !v);
        }}
        coachMessages={coachMessages}
        onAskCoach={(q) => {
          if (!hideEngineAssist) handleAskCoach(q);
        }}
        sanHistory={sanHistory}
        moveTimesMs={moveTimesMs}
        startTurn={safeCreateChess(startFen).turn()}
        viewPly={viewPly}
        onJumpToPly={(ply) => {
          setViewPly(ply);
          setSelectedSquare(null);
          setLastMoveAnim(null);
        }}
        opening={opening}
        currentFen={displayedFen}
        currentPgn={formattedPgn}
        onImportFenOrPgn={handleImportFenOrPgn}
        reviewReport={reviewReport}
        reviewLoading={reviewLoading}
        onRunReview={handleRunReview}
        puzzles={CURATED_PUZZLES}
        activePuzzleId={activePuzzle?.id ?? null}
        solvedPuzzleIds={solvedPuzzleIds}
        puzzleSolvedDates={allPuzzleSolvedDates}
        puzzleRating={puzzleRating}
        puzzleStreak={puzzleStreak}
        onStartPuzzle={(puz) => {
          startMatch({ ...config, mode: 'puzzle' }, puz);
          setDrawerOpen(false);
        }}
        savedGames={savedGames}
        onLoadSavedGame={handleLoadSavedGame}
        onDeleteSavedGame={handleDeleteSavedGame}
        audioSettings={audioSettings}
        onUpdateAudioSettings={(next) => {
          soundEngine.setSettings(next);
          setAudioSettings(next);
        }}
        theme={theme}
        onChangeTheme={(t) => {
          soundEngine.playUiClick();
          setTheme(t);
        }}
        cameraLocked={cameraLocked}
        onToggleCameraLock={() => {
          soundEngine.playUiClick();
          setCameraLocked((l) => !l);
        }}
        showCoordinates={showCoordinates}
        onToggleShowCoordinates={() => {
          soundEngine.playUiClick();
          setShowCoordinates((v) => !v);
        }}
        animateMoves={animateMoves}
        onToggleAnimateMoves={() => {
          soundEngine.playUiClick();
          setAnimateMoves((v) => !v);
        }}
        boardScale={boardScale}
        onChangeBoardScale={(next) => setBoardScale(clampBoardScale(next, 1))}
        authUser={authUser}
        authLoading={authLoading}
        isOnlineNetwork={isOnlineNetwork}
        playerProfile={playerProfile}
        localIdentity={localIdentity}
        localSummary={localSummary}
        onlineSubView={onlineSubView}
        onOnlineSubViewChange={setOnlineSubView}
        leaderboard={leaderboard}
        openMatches={openMatches}
        myOnlineMatches={myOnlineMatches}
        activeOnlineMatch={activeOnlineMatch}
        onSignInGoogle={handleSignInGoogle}
        onSignInEmail={handleSignInEmail}
        onSignUpEmail={handleSignUpEmail}
        onResendVerification={handleResendVerification}
        onRefreshVerification={handleRefreshVerification}
        onSendPasswordReset={handleSendPasswordReset}
        onSignOut={handleSignOut}
        onUpdateProfile={handleUpdateProfile}
        onStartOfflineSetup={() => {
          setDrawerOpen(false);
          setSetupOpen(true);
        }}
        onCreateOnlineMatch={handleCreateOnlineMatch}
        onJoinOnlineMatch={handleJoinOnlineMatch}
        onQuickMatch={handleQuickMatch}
        onOpenExistingMatch={handleEnterOnlineMatch}
        onAbortWaitingMatch={handleAbortWaitingMatch}
        onReplayOnlineMatch={handleReplayOnlineMatch}
        matchMessages={matchMessages}
        onSendMatchMessage={handleSendMatchMessage}
        academySubTab={academySubTab}
        onAcademySubTabChange={setAcademySubTab}
        dailyDateKey={dailyDateKey}
        dailyPuzzle={dailyPuzzle}
        isDailyPuzzleActive={isDailyPuzzleActive}
        dailyElapsedMs={dailyElapsedMs}
        dailyLeaderboard={dailyLeaderboard}
        myDailySolve={myDailySolve}
        localDailySolve={localDailySolve}
        submittingDailySolve={submittingDailySolve}
        onStartDailyPuzzle={handleStartDailyPuzzle}
        onSubmitLocalDailyToCloud={handleSubmitLocalDailyToCloud}
        repertoireLines={OPENING_REPERTOIRE}
        activeOpening={activeOpening}
        openingStepIdx={openingStepIdx}
        openingStatus={openingStatus}
        openingFeedback={openingFeedback}
        openingMistakes={openingMistakes}
        masteredOpeningIds={masteredOpeningIds}
        onStartOpeningPractice={(line) => {
          startOpeningPractice(line);
        }}
        onRestartOpeningPractice={handleRestartOpeningPractice}
        entitlement={entitlement}
        onUpdateEntitlement={setEntitlement}
      />

      {/* Modals */}
      {setupOpen && (
        <NewGameModal
          initialConfig={config}
          onStart={(next) => startMatch(next)}
          onOpenOnline={() => {
            setPhase('playing');
            setDrawerTab('online');
            setDrawerOpen(true);
          }}
          onClose={() => setSetupOpen(false)}
        />
      )}

      {pendingPromotion && (
        <PromotionModal
          color={pendingPromotion.color}
          onSelect={(piece) => {
            const p = pendingPromotion;
            setPendingPromotion(null);
            commitMove(p.from, p.to, piece);
          }}
          onCancel={() => setPendingPromotion(null)}
        />
      )}

      {showGameOverModal && gameOver && (
        <GameOverModal
          gameOver={gameOver}
          openingName={opening?.name ?? null}
          moveCount={sanHistory.length}
          entitlement={entitlement}
          onOpenPlans={() => {
            setShowGameOverModal(false);
            setDrawerTab('settings');
            setDrawerOpen(true);
          }}
          onAnalyze={() => {
            setShowGameOverModal(false);
            setDrawerTab('review');
            setDrawerOpen(true);
            handleRunReview();
          }}
          onRematch={() => {
            if (config.mode === 'online') {
              setShowGameOverModal(false);
              setDrawerTab('online');
              setDrawerOpen(true);
            } else {
              startMatch(config);
            }
          }}
          onNewSetup={() => {
            setShowGameOverModal(false);
            setSetupOpen(true);
          }}
          onClose={() => setShowGameOverModal(false)}
        />
      )}
    </div>
  );
}
