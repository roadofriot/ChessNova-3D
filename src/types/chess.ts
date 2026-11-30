import type { Color, PieceSymbol, Square } from 'chess.js';

export type GameMode = 'ai' | 'local' | 'bot' | 'puzzle' | 'opening' | 'analysis' | 'online';

export type CoreDifficultyId = 'basic' | 'intermediate' | 'advanced';

export type DifficultyId =
  | CoreDifficultyId
  | 'beginner'
  | 'easy'
  | 'expert'
  | 'master';

export const CORE_DIFFICULTY_IDS: readonly CoreDifficultyId[] = [
  'basic',
  'intermediate',
  'advanced',
] as const;

export interface DifficultyProfile {
  id: DifficultyId;
  label: string;
  elo: number;
  depth: number;
  maxTimeMs: number;
  noiseCp: number;
  blunderChance: number;
  description: string;
}

export const DIFFICULTY_PROFILES: Record<DifficultyId, DifficultyProfile> = {
  basic: {
    id: 'basic',
    label: 'Basic',
    elo: 850,
    depth: 1,
    maxTimeMs: 45,
    noiseCp: 160,
    blunderChance: 0.22,
    description: 'Fast, approachable play with relaxed tactical vision for casual matches.',
  },
  intermediate: {
    id: 'intermediate',
    label: 'Intermediate',
    elo: 1350,
    depth: 2,
    maxTimeMs: 110,
    noiseCp: 35,
    blunderChance: 0.03,
    description: 'Snappy club-level calculation balancing positional play and two-move tactics.',
  },
  advanced: {
    id: 'advanced',
    label: 'Advanced',
    elo: 1850,
    depth: 3,
    maxTimeMs: 220,
    noiseCp: 0,
    blunderChance: 0,
    description: 'Fast, sharp tactical calculation with quiescence search and full discipline.',
  },
  // Legacy difficulty keys retained for saved-session compatibility
  beginner: {
    id: 'beginner',
    label: 'Basic',
    elo: 850,
    depth: 1,
    maxTimeMs: 45,
    noiseCp: 180,
    blunderChance: 0.26,
    description: 'Fast, relaxed play with occasional tactical oversights.',
  },
  easy: {
    id: 'easy',
    label: 'Basic',
    elo: 1000,
    depth: 2,
    maxTimeMs: 80,
    noiseCp: 100,
    blunderChance: 0.12,
    description: 'Develops pieces cleanly and punishes obvious blunders.',
  },
  expert: {
    id: 'expert',
    label: 'Advanced',
    elo: 1950,
    depth: 3,
    maxTimeMs: 240,
    noiseCp: 0,
    blunderChance: 0,
    description: 'Fast iterative calculation and disciplined endgame play.',
  },
  master: {
    id: 'master',
    label: 'Advanced',
    elo: 2100,
    depth: 3,
    maxTimeMs: 260,
    noiseCp: 0,
    blunderChance: 0,
    description: 'Maximum fast offline engine strength with quiescence search.',
  },
};

export function normalizeDifficultyId(id: unknown): CoreDifficultyId {
  if (id === 'basic' || id === 'beginner' || id === 'easy') return 'basic';
  if (id === 'advanced' || id === 'expert' || id === 'master') return 'advanced';
  return 'intermediate';
}

export interface TimeControl {
  id: string;
  label: string;
  category: 'Untimed' | 'Bullet' | 'Blitz' | 'Rapid' | 'Classical';
  initialSeconds: number; // 0 = untimed
  incrementSeconds: number;
}

export const TIME_CONTROLS: TimeControl[] = [
  { id: 'untimed', label: 'Untimed', category: 'Untimed', initialSeconds: 0, incrementSeconds: 0 },
  { id: '1+0', label: '1 min', category: 'Bullet', initialSeconds: 60, incrementSeconds: 0 },
  { id: '2+0', label: '2 min', category: 'Bullet', initialSeconds: 120, incrementSeconds: 0 },
  { id: '3+2', label: '3 + 2', category: 'Blitz', initialSeconds: 180, incrementSeconds: 2 },
  { id: '5+0', label: '5 min', category: 'Blitz', initialSeconds: 300, incrementSeconds: 0 },
  { id: '10+0', label: '10 min', category: 'Rapid', initialSeconds: 600, incrementSeconds: 0 },
  { id: '15+10', label: '15 + 10', category: 'Rapid', initialSeconds: 900, incrementSeconds: 10 },
  { id: '30+0', label: '30 min', category: 'Classical', initialSeconds: 1800, incrementSeconds: 0 },
];

export type BoardThemeId = 'walnut' | 'marble' | 'obsidian' | 'crystal';

export interface BoardThemeMeta {
  id: BoardThemeId;
  label: string;
  swatchLight: string;
  swatchDark: string;
  accent: string;
}

export const BOARD_THEMES: BoardThemeMeta[] = [
  {
    id: 'walnut',
    label: 'Classic Walnut',
    swatchLight: '#F0E4CE',
    swatchDark: '#8B5E3C',
    accent: '#D4A359',
  },
  {
    id: 'marble',
    label: 'Ivory & Slate',
    swatchLight: '#F2F0EA',
    swatchDark: '#5B6773',
    accent: '#D4AF37',
  },
  {
    id: 'obsidian',
    label: 'Silver & Graphite',
    swatchLight: '#CFD4DC',
    swatchDark: '#47505E',
    accent: '#D9A75A',
  },
  {
    id: 'crystal',
    label: 'Ice & Nordic Blue',
    swatchLight: '#E5EFF7',
    swatchDark: '#527894',
    accent: '#78B7D6',
  },
];

export type CameraPreset = 'white' | 'black' | 'top' | 'cinematic' | 'side';

export type ViewDimension = '3d' | '2d';

export interface EngineLine {
  uci: string;
  san: string;
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
  scoreCp: number; // Always from White's perspective (+ = White better)
  mateIn: number | null; // Positive = White mates in N, Negative = Black mates in N
  pvSan: string[];
}

export interface EngineAnalysisResult {
  fen: string;
  depth: number;
  nodes: number;
  timeMs: number;
  bestMove: EngineLine | null;
  lines: EngineLine[];
  opponentThreat: EngineLine | null;
}

export type MoveClassification =
  | 'Brilliant'
  | 'Best'
  | 'Excellent'
  | 'Good'
  | 'Inaccuracy'
  | 'Mistake'
  | 'Blunder'
  | 'Missed Win';

export interface AnalyzedMove {
  ply: number;
  moveNumber: number;
  color: Color;
  san: string;
  from: Square;
  to: Square;
  fenAfter: string;
  evalBeforeCp: number; // White perspective
  evalAfterCp: number; // White perspective
  cpLoss: number; // >= 0 from mover's perspective
  bestMoveSan: string;
  classification: MoveClassification;
}

export interface GameReviewReport {
  whiteAccuracy: number;
  blackAccuracy: number;
  moves: AnalyzedMove[];
  counts: {
    w: Record<MoveClassification, number>;
    b: Record<MoveClassification, number>;
  };
  summary: string;
}

export interface ProgressiveHint {
  level: 1 | 2 | 3 | 4 | 5;
  zoneText: string;
  pieceText: string;
  targetSquareText: string;
  tacticalIdeaText: string;
  fullMoveText: string;
  from: Square;
  to: Square;
  san: string;
  pieceType: PieceSymbol;
  pieceColor: Color;
  tacticTag: string;
  pvSan: string[];
  scoreLabel: string;
}

export interface VisualArrow {
  from: Square;
  to: Square;
  kind: 'best' | 'candidate' | 'threat' | 'defense';
}

export interface GhostPieceHint {
  square: Square;
  type: PieceSymbol;
  color: Color;
}

export interface ThreatOverlay {
  attackedByOpponent: Square[];
  defendedByPlayer: Square[];
  hangingSquares: Square[];
}

export interface ChessPuzzle {
  id: string;
  title: string;
  category:
    | 'Mate in 1'
    | 'Mate in 2'
    | 'Fork'
    | 'Pin'
    | 'Skewer'
    | 'Back Rank'
    | 'Sacrifice'
    | 'Endgame';
  rating: number;
  fen: string;
  solutionUci: string[]; // Alternating player, opponent, player...
  themeHint: string;
  explanation: string;
}

export interface SavedGameRecord {
  id: string;
  dateIso: string;
  mode: GameMode;
  difficulty?: DifficultyId;
  playerColor: Color;
  result: string; // '1-0' | '0-1' | '1/2-1/2' | '*'
  reason: string;
  openingName: string;
  movesCount: number;
  pgn: string;
  fen: string;
  moveTimesMs?: number[];
  whiteAccuracy?: number;
  blackAccuracy?: number;
  blundersCount?: number;
  tacticalWeakness?: string;
}

export interface CoachMessage {
  id: string;
  role: 'user' | 'coach';
  text: string;
  evalTag?: string;
  pvLine?: string;
}

export interface GameConfig {
  mode: GameMode;
  difficulty: DifficultyId;
  playerColor: Color;
  timeControlId: string;
  botWhiteDifficulty?: DifficultyId;
  botBlackDifficulty?: DifficultyId;
  touchClockMode?: boolean;
  autoPunchBotClock?: boolean;
  botClockPolicyV2?: boolean;
}

export const DEFAULT_GAME_CONFIG: GameConfig = {
  mode: 'ai',
  difficulty: 'intermediate',
  playerColor: 'w',
  timeControlId: '5+0',
  botWhiteDifficulty: 'intermediate',
  botBlackDifficulty: 'advanced',
  touchClockMode: true,
  autoPunchBotClock: true,
  botClockPolicyV2: true,
};

/**
 * Determines whether the just-completed mover's Touch Clock should punch
 * automatically with zero delay (defaulting to true for bot moves so bots
 * never pause or burn clock waiting for a manual tap).
 */
export function shouldAutoTapClock(
  config: Pick<GameConfig, 'mode' | 'playerColor' | 'autoPunchBotClock'>,
  moverColor: Color
): boolean {
  const isBotMove =
    config.mode === 'bot' ||
    (config.mode === 'ai' && moverColor !== config.playerColor);
  if (!isBotMove) return false;
  return config.autoPunchBotClock !== false;
}

export interface TimeoutSummary {
  timedOutColor: Color;
  totalMatchMs: number;
  movesPlayed: number;
  whiteTotalMs: number;
  blackTotalMs: number;
  whiteAvgMs: number;
  blackAvgMs: number;
  opponentRemainingSec: number;
  awaitingTapOut: boolean;
}

export interface GameOverState {
  winner: Color | 'draw';
  resultCode: '1-0' | '0-1' | '1/2-1/2';
  reason: string;
  timeoutSummary?: TimeoutSummary;
}

export interface AudioSettings {
  masterMuted: boolean;
  masterVolume: number; // 0..1 overall audio gain
  soundEffectsVolume: number; // 0..1 piece move & capture volume multiplier
  uiClicks: boolean;
  moveSounds: boolean;
  gameEndFanfare: boolean;
  voiceEnabled: boolean; // Spoken chess move, check, outcome, and coach announcements
  voiceVolume: number; // 0..1 voice audio gain
  moveVolume: number; // 0..1
  captureVolume: number; // 0..1
  checkVolume: number; // 0..1
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  masterMuted: false,
  masterVolume: 1.0,
  soundEffectsVolume: 0.85,
  uiClicks: true,
  moveSounds: true,
  gameEndFanfare: true,
  voiceEnabled: true,
  voiceVolume: 0.92,
  moveVolume: 0.8,
  captureVolume: 0.85,
  checkVolume: 0.85,
};

export interface PlayerProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  bio: string;
  rating: number;
  peakRating: number;
  wins: number;
  losses: number;
  draws: number;
  gamesPlayed: number;
  winStreak: number;
  bestStreak: number;
  isPublic: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type OnlineMatchStatus = 'waiting' | 'active' | 'finished' | 'aborted';

export interface OnlineMatchDoc {
  matchId: string;
  roomCode: string;
  isPublic: boolean;
  lobbyState: 'open_public' | 'closed';
  status: OnlineMatchStatus;
  timeControlId: string;
  initialSeconds: number;
  incrementSeconds: number;
  creatorUid: string;
  whiteUid: string;
  whiteName: string;
  whiteRating: number;
  blackUid: string;
  blackName: string;
  blackRating: number;
  fen: string;
  turn: Color;
  moveCount: number;
  lastMoveSan: string;
  lastMoveFrom: string;
  lastMoveTo: string;
  pgn: string;
  whiteClockSec: number;
  blackClockSec: number;
  drawOfferBy: '' | 'w' | 'b';
  winner: '' | 'w' | 'b' | 'draw';
  resultCode: '*' | '1-0' | '0-1' | '1/2-1/2';
  endReason: string;
  whiteEloDelta: number;
  blackEloDelta: number;
  whiteSettled: boolean;
  blackSettled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OpeningMoveStep {
  san: string;
  note: string;
}

export interface OpeningRepertoireLine {
  id: string;
  eco: string;
  name: string;
  variation: string;
  side: Color;
  difficulty: 'Fundamental' | 'Club' | 'Master';
  description: string;
  steps: OpeningMoveStep[];
}

export interface DailyPuzzleSolveDoc {
  solveId: string;
  dateKey: string;
  puzzleId: string;
  uid: string;
  displayName: string;
  photoURL: string;
  solveTimeMs: number;
  mistakes: number;
  isPublic: boolean;
  solvedAt?: unknown;
}

export interface LocalDailySolveRecord {
  dateKey: string;
  puzzleId: string;
  solveTimeMs: number;
  mistakes: number;
  syncedToCloud: boolean;
}

export interface MatchChatMessage {
  messageId: string;
  matchId: string;
  senderUid: string;
  senderName: string;
  senderColor: 'w' | 'b';
  text: string;
  participantUids: string[];
  createdAt?: unknown;
}



