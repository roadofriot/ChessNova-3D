import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import type {
  AnalyzedMove,
  DifficultyId,
  EngineAnalysisResult,
  EngineLine,
  GameReviewReport,
  MoveClassification,
} from '../types/chess';
import { DIFFICULTY_PROFILES, normalizeDifficultyId } from '../types/chess';

// Tapered PeSTO-inspired piece values and piece-square tables (White perspective, rank 8 -> rank 1)
const MG_VAL: Record<PieceSymbol, number> = {
  p: 82,
  n: 337,
  b: 365,
  r: 477,
  q: 1025,
  k: 20000,
};

const EG_VAL: Record<PieceSymbol, number> = {
  p: 94,
  n: 281,
  b: 297,
  r: 512,
  q: 936,
  k: 20000,
};

const PHASE_WEIGHT: Record<PieceSymbol, number> = {
  p: 0,
  n: 1,
  b: 1,
  r: 2,
  q: 4,
  k: 0,
};

const PST_MG: Record<PieceSymbol, number[]> = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    98, 134, 61, 95, 68, 126, 34, -11,
    -6, 7, 26, 31, 65, 56, 25, -20,
    -14, 13, 6, 21, 23, 12, 17, -23,
    -27, -2, -5, 12, 17, 6, 10, -25,
    -26, -4, -4, -10, 3, 3, 33, -12,
    -35, -1, -20, -23, -15, 24, 38, -22,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -167, -89, -34, -49, 61, -97, -15, -107,
    -73, -41, 72, 36, 23, 62, 7, -17,
    -47, 60, 37, 65, 84, 129, 73, 44,
    -9, 17, 19, 53, 37, 69, 18, 22,
    -13, 4, 16, 13, 28, 19, 21, -8,
    -23, -9, 12, 10, 19, 17, 25, -16,
    -29, -53, -12, -3, -1, 18, -14, -19,
    -105, -21, -58, -33, -17, -28, -19, -23,
  ],
  b: [
    -29, 4, -82, -37, -25, -42, 7, -8,
    -26, 16, -18, -13, 30, 59, 18, -47,
    -16, 37, 43, 40, 35, 50, 37, -2,
    -4, 5, 19, 50, 37, 37, 7, -2,
    -6, 13, 13, 26, 34, 12, 10, 4,
    0, 15, 15, 15, 14, 27, 18, 10,
    4, 15, 16, 0, 7, 21, 33, 1,
    -33, -3, -14, -21, -13, -12, -39, -21,
  ],
  r: [
    32, 42, 32, 51, 63, 9, 31, 43,
    27, 32, 58, 62, 80, 67, 26, 44,
    -5, 19, 26, 36, 17, 45, 61, 16,
    -24, -11, 7, 26, 24, 35, -8, -20,
    -36, -26, -12, -1, 9, -7, 6, -23,
    -45, -25, -16, -17, 3, 0, -5, -33,
    -44, -16, -20, -9, -1, 11, -6, -71,
    -19, -13, 1, 17, 16, 7, -37, -26,
  ],
  q: [
    -28, 0, 29, 12, 59, 44, 43, 45,
    -24, -39, -5, 1, -16, 57, 28, 54,
    -13, -17, 7, 8, 29, 56, 47, 57,
    -27, -27, -16, -16, -1, 17, -2, 1,
    -9, -26, -9, -10, -2, -4, 3, -3,
    -14, 2, -11, -2, -5, 2, 14, 5,
    -35, -8, 11, 2, 8, 15, -3, 1,
    -1, -18, -9, 10, -15, -25, -31, -50,
  ],
  k: [
    -65, 23, 16, -15, -56, -34, 2, 13,
    29, -1, -20, -7, -8, -4, -38, -29,
    -9, 24, 2, -16, -20, 6, 22, -22,
    -17, -20, -12, -27, -30, -25, -14, -36,
    -49, -1, -27, -39, -46, -44, -33, -51,
    -14, -14, -22, -46, -44, -30, -15, -27,
    1, 7, -8, -64, -43, -16, 9, 8,
    -15, 36, 12, -54, 8, -28, 24, 14,
  ],
};

const PST_EG: Record<PieceSymbol, number[]> = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    178, 173, 158, 134, 147, 132, 165, 187,
    94, 100, 85, 67, 56, 53, 82, 84,
    32, 24, 13, 5, -2, 4, 17, 17,
    13, 9, -3, -7, -7, -8, 3, -1,
    4, 7, -6, 1, 0, -5, -1, -8,
    13, 8, 8, 10, 13, 0, 2, -7,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -58, -38, -13, -28, -31, -27, -63, -99,
    -25, -8, -25, -2, -9, -25, -24, -52,
    -24, -20, 10, 9, -1, -9, -19, -41,
    -17, 3, 22, 22, 22, 11, 8, -18,
    -18, -6, 16, 25, 16, 17, 4, -18,
    -23, -3, -1, 15, 10, -3, -20, -22,
    -42, -20, -10, -5, -2, -20, -23, -44,
    -29, -51, -23, -15, -22, -18, -50, -64,
  ],
  b: [
    -14, -21, -11, -8, -7, -9, -17, -24,
    -8, -4, 7, -12, -3, -13, -4, -14,
    2, -8, 0, -1, -2, 6, 0, 4,
    -3, 9, 12, 9, 14, 10, 3, 2,
    -6, 3, 13, 19, 7, 10, -3, -9,
    -12, -3, 8, 10, 13, 3, -7, -15,
    -14, -18, -7, -1, 4, -9, -15, -27,
    -23, -9, -23, -5, -9, -16, -5, -17,
  ],
  r: [
    13, 10, 18, 15, 12, 12, 8, 5,
    11, 13, 13, 11, -3, 3, 8, 3,
    7, 7, 7, 5, 4, -3, -5, -3,
    4, 3, 13, 1, 2, 1, -1, 2,
    3, 5, 8, 4, -5, -6, -8, -11,
    -4, 0, -5, -1, -7, -12, -8, -16,
    -6, -6, 0, 2, -9, -9, -11, -3,
    -9, 2, 3, -1, -5, -13, 4, -20,
  ],
  q: [
    -9, 22, 22, 27, 27, 19, 10, 20,
    -17, 20, 32, 41, 58, 25, 30, 0,
    -20, 6, 9, 49, 47, 35, 19, 9,
    3, 22, 24, 45, 57, 40, 57, 36,
    -18, 28, 19, 47, 31, 34, 39, 23,
    -16, -27, 15, 6, 9, 17, 10, 5,
    -22, -23, -30, -16, -16, -23, -36, -32,
    -33, -28, -22, -43, -5, -32, -20, -41,
  ],
  k: [
    -74, -35, -18, -18, -11, 15, 4, -17,
    -12, 17, 14, 17, 17, 38, 23, 11,
    10, 17, 23, 15, 20, 45, 44, 13,
    -8, 22, 24, 27, 26, 33, 26, 3,
    -18, -4, 21, 24, 27, 23, 9, -11,
    -19, -3, 11, 21, 23, 16, 7, -9,
    -27, -11, 4, 13, 14, 4, -5, -17,
    -53, -34, -21, -11, -28, -14, -24, -43,
  ],
};

const MATE_SCORE = 50000;
const INF = 100000;

interface TTEntry {
  depth: number;
  score: number;
  flag: 'EXACT' | 'LOWER' | 'UPPER';
  bestMoveUci?: string;
}

const tt = new Map<string, TTEntry>();
const MAX_TT_SIZE = 50000;

let nodesSearched = 0;
let searchDeadline = 0;
let searchAborted = false;

function moveToUci(m: Move): string {
  return `${m.from}${m.to}${m.promotion ?? ''}`;
}

function positionKey(chess: Chess): string {
  // First 4 FEN fields uniquely identify board + turn + castling + en-passant
  const parts = chess.fen().split(' ');
  return `${parts[0]} ${parts[1]} ${parts[2]} ${parts[3]}`;
}

function evaluateBoard(chess: Chess): number {
  const board = chess.board();
  let mgWhite = 0;
  let mgBlack = 0;
  let egWhite = 0;
  let egBlack = 0;
  let phase = 0;
  let wBishops = 0;
  let bBishops = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      const type = cell.type;
      phase += PHASE_WEIGHT[type];
      if (cell.color === 'w') {
        const idx = r * 8 + c;
        mgWhite += MG_VAL[type] + PST_MG[type][idx];
        egWhite += EG_VAL[type] + PST_EG[type][idx];
        if (type === 'b') wBishops++;
      } else {
        const idx = (7 - r) * 8 + c;
        mgBlack += MG_VAL[type] + PST_MG[type][idx];
        egBlack += EG_VAL[type] + PST_EG[type][idx];
        if (type === 'b') bBishops++;
      }
    }
  }

  if (wBishops >= 2) {
    mgWhite += 30;
    egWhite += 45;
  }
  if (bBishops >= 2) {
    mgBlack += 30;
    egBlack += 45;
  }

  const mgPhase = Math.min(phase, 24);
  const egPhase = 24 - mgPhase;
  const mgScore = mgWhite - mgBlack;
  const egScore = egWhite - egBlack;
  const whitePerspective = Math.round((mgScore * mgPhase + egScore * egPhase) / 24);

  return chess.turn() === 'w' ? whitePerspective : -whitePerspective;
}

const MVV_VAL: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

function scoreMoveOrder(m: Move, ttBestUci?: string): number {
  if (ttBestUci && moveToUci(m) === ttBestUci) return 100000;
  let score = 0;
  if (m.captured) {
    score += 10000 + MVV_VAL[m.captured] * 10 - MVV_VAL[m.piece];
  }
  if (m.promotion) {
    score += 8500 + MVV_VAL[m.promotion];
  }
  if (m.san.includes('+')) score += 400;
  if (m.san === 'O-O' || m.san === 'O-O-O') score += 300;
  return score;
}

function shouldAbortSearch(): boolean {
  // Check every 16 nodes so mobile JS engines honor strict millisecond caps
  if ((nodesSearched & 15) === 0 && performance.now() > searchDeadline) {
    searchAborted = true;
    return true;
  }
  return false;
}

function quiescence(chess: Chess, alpha: number, beta: number, qDepth: number): number {
  nodesSearched++;
  if (shouldAbortSearch()) return 0;

  const standPat = evaluateBoard(chess);
  if (standPat >= beta) return beta;
  if (alpha < standPat) alpha = standPat;
  if (qDepth <= 0) return alpha;

  const moves = chess.moves({ verbose: true }).filter((m) => m.captured || m.promotion);
  if (moves.length === 0) return alpha;

  moves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  for (const m of moves) {
    // Delta pruning: skip captures that cannot plausibly raise alpha
    if (!m.promotion && m.captured && standPat + MVV_VAL[m.captured] + 180 < alpha) {
      continue;
    }
    chess.move(m);
    const score = -quiescence(chess, -beta, -alpha, qDepth - 1);
    chess.undo();
    if (searchAborted) return 0;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  ply: number
): number {
  nodesSearched++;
  if (shouldAbortSearch()) return 0;

  if (ply > 0 && chess.isDraw()) {
    return 0;
  }

  const alphaOrig = alpha;
  const key = positionKey(chess);
  const cached = tt.get(key);
  if (cached && cached.depth >= depth && ply > 0) {
    if (cached.flag === 'EXACT') return cached.score;
    if (cached.flag === 'LOWER') alpha = Math.max(alpha, cached.score);
    else if (cached.flag === 'UPPER') beta = Math.min(beta, cached.score);
    if (alpha >= beta) return cached.score;
  }

  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) {
    if (chess.isCheck()) {
      return -MATE_SCORE + ply;
    }
    return 0;
  }

  if (depth <= 0) {
    return quiescence(chess, alpha, beta, 2);
  }

  const ttBestUci = cached?.bestMoveUci;
  moves.sort((a, b) => scoreMoveOrder(b, ttBestUci) - scoreMoveOrder(a, ttBestUci));

  let bestScore = -INF;
  let bestUci = moveToUci(moves[0]);

  for (const m of moves) {
    chess.move(m);
    const score = -negamax(chess, depth - 1, -beta, -alpha, ply + 1);
    chess.undo();
    if (searchAborted) return 0;

    if (score > bestScore) {
      bestScore = score;
      bestUci = moveToUci(m);
    }
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }

  if (tt.size > MAX_TT_SIZE) {
    tt.clear();
  }
  const flag: TTEntry['flag'] =
    bestScore <= alphaOrig ? 'UPPER' : bestScore >= beta ? 'LOWER' : 'EXACT';
  tt.set(key, { depth, score: bestScore, flag, bestMoveUci: bestUci });

  return bestScore;
}

function extractPv(fen: string, firstMove: Move, maxPlies = 5): string[] {
  const probe = new Chess(fen);
  const pv: string[] = [];
  const applied = probe.move(firstMove);
  if (!applied) return pv;
  pv.push(applied.san);

  for (let i = 1; i < maxPlies; i++) {
    const entry = tt.get(positionKey(probe));
    if (!entry?.bestMoveUci) break;
    const uci = entry.bestMoveUci;
    const from = uci.slice(0, 2) as Square;
    const to = uci.slice(2, 4) as Square;
    const promotion = uci.length > 4 ? (uci[4] as PieceSymbol) : undefined;
    try {
      const m = probe.move({ from, to, promotion });
      if (!m) break;
      pv.push(m.san);
    } catch {
      break;
    }
  }
  return pv;
}

function toMateIn(scoreMoverPerspective: number, turn: Color): number | null {
  const abs = Math.abs(scoreMoverPerspective);
  if (abs < MATE_SCORE - 200) return null;
  const plies = Math.max(1, MATE_SCORE - abs);
  const moves = Math.ceil(plies / 2);
  const moverMates = scoreMoverPerspective > 0;
  const whiteMates = (turn === 'w' && moverMates) || (turn === 'b' && !moverMates);
  return whiteMates ? moves : -moves;
}

function toWhiteCp(scoreMoverPerspective: number, turn: Color): number {
  const cp = turn === 'w' ? scoreMoverPerspective : -scoreMoverPerspective;
  return Math.max(-15000, Math.min(15000, cp));
}

export function analyzePosition(
  fen: string,
  targetDepth: number,
  maxTimeMs: number,
  multiPv = 3,
  includeThreat = true,
  includePv = true
): EngineAnalysisResult {
  const startTime = performance.now();
  const chess = new Chess(fen);
  const turn = chess.turn();
  const legalMoves = chess.moves({ verbose: true });

  if (legalMoves.length === 0) {
    return {
      fen,
      depth: 0,
      nodes: 1,
      timeMs: 1,
      bestMove: null,
      lines: [],
      opponentThreat: null,
    };
  }

  // Fast path: immediate checkmate-in-1 detection via SAN suffix
  const mateMoves = legalMoves.filter((m) => m.san.endsWith('#'));
  if (mateMoves.length > 0 && multiPv === 1) {
    const m = mateMoves[0];
    const score = MATE_SCORE - 1;
    const bestLine: EngineLine = {
      uci: moveToUci(m),
      san: m.san,
      from: m.from,
      to: m.to,
      promotion: m.promotion,
      scoreCp: toWhiteCp(score, turn),
      mateIn: toMateIn(score, turn),
      pvSan: [m.san],
    };
    return {
      fen,
      depth: 1,
      nodes: 1,
      timeMs: 1,
      bestMove: bestLine,
      lines: [bestLine],
      opponentThreat: null,
    };
  }

  nodesSearched = 0;
  searchAborted = false;
  searchDeadline = startTime + maxTimeMs;

  let completedDepth = 1;
  let scoredMoves: Array<{ move: Move; score: number }> = legalMoves.map((move) => ({
    move,
    score: scoreMoveOrder(move),
  }));

  for (let depth = 1; depth <= targetDepth; depth++) {
    const roundScores: Array<{ move: Move; score: number }> = [];
    scoredMoves.sort((a, b) => b.score - a.score);

    for (const item of scoredMoves) {
      if (item.move.san.endsWith('#')) {
        roundScores.push({ move: item.move, score: MATE_SCORE - 1 });
        continue;
      }
      chess.move(item.move);
      let score: number;
      if (depth === 1) {
        // Fast 1-ply scan for instant Beginner play and guaranteed complete root ordering
        if (chess.isDraw() || chess.isStalemate()) {
          score = 0;
        } else {
          score = -evaluateBoard(chess);
        }
      } else {
        score = -negamax(chess, depth - 1, -INF, INF, 1);
      }
      chess.undo();
      if (searchAborted) break;
      roundScores.push({ move: item.move, score });
    }

    if (searchAborted) {
      if (depth === 1 && roundScores.length > 0) {
        scoredMoves = roundScores;
        completedDepth = 1;
      }
      break;
    }

    scoredMoves = roundScores;
    completedDepth = depth;
    if (performance.now() - startTime > maxTimeMs * 0.65) break;
  }

  scoredMoves.sort((a, b) => b.score - a.score);

  const topN = scoredMoves.slice(0, Math.min(multiPv, scoredMoves.length));
  const lines: EngineLine[] = topN.map(({ move, score }, idx) => ({
    uci: moveToUci(move),
    san: move.san,
    from: move.from,
    to: move.to,
    promotion: move.promotion,
    scoreCp: toWhiteCp(score, turn),
    mateIn: toMateIn(score, turn),
    pvSan: includePv && idx < 3 ? extractPv(fen, move, 4) : [move.san],
  }));

  let opponentThreat: EngineLine | null = null;
  if (includeThreat && !chess.isCheck()) {
    const parts = fen.split(' ');
    parts[1] = turn === 'w' ? 'b' : 'w';
    parts[3] = '-';
    const nullFen = parts.join(' ');
    try {
      const oppChess = new Chess(nullFen);
      if (!oppChess.isCheck()) {
        const oppResult = analyzePosition(nullFen, 2, 95, 1, false, false);
        opponentThreat = oppResult.bestMove;
      }
    } catch {
      opponentThreat = null;
    }
  }

  return {
    fen,
    depth: completedDepth,
    nodes: nodesSearched,
    timeMs: Math.max(1, Math.round(performance.now() - startTime)),
    bestMove: lines[0] ?? null,
    lines,
    opponentThreat,
  };
}

export function chooseDifficultyMove(fen: string, difficulty: DifficultyId): EngineAnalysisResult {
  const normalized = normalizeDifficultyId(difficulty);
  const profile = DIFFICULTY_PROFILES[difficulty] ?? DIFFICULTY_PROFILES[normalized];
  const needsNoise = profile.noiseCp > 0 || profile.blunderChance > 0;
  const analysis = analyzePosition(
    fen,
    profile.depth,
    profile.maxTimeMs,
    needsNoise ? 4 : 1,
    false,
    false
  );

  if (analysis.lines.length <= 1 || !needsNoise) {
    return analysis;
  }

  const chess = new Chess(fen);
  const turn = chess.turn();
  const sign = turn === 'w' ? 1 : -1;

  if (Math.random() < profile.blunderChance && analysis.lines.length >= 2) {
    const pickIdx = Math.min(
      analysis.lines.length - 1,
      1 + Math.floor(Math.random() * Math.min(3, analysis.lines.length - 1))
    );
    const chosen = analysis.lines[pickIdx];
    return { ...analysis, bestMove: chosen };
  }

  let bestNoisy = analysis.lines[0];
  let bestNoisyVal = -INF;
  for (const line of analysis.lines) {
    const noise = (Math.random() * 2 - 1) * profile.noiseCp;
    const val = line.scoreCp * sign + noise;
    if (val > bestNoisyVal) {
      bestNoisyVal = val;
      bestNoisy = line;
    }
  }

  return { ...analysis, bestMove: bestNoisy };
}

function classifyMove(
  cpLoss: number,
  evalBeforeMover: number,
  evalAfterMover: number,
  isEngineBest: boolean,
  isSacrifice: boolean
): MoveClassification {
  if (isEngineBest && isSacrifice && evalAfterMover >= 150) return 'Brilliant';
  if (isEngineBest || cpLoss <= 12) return 'Best';
  if (cpLoss <= 30) return 'Excellent';
  if (cpLoss <= 65) return 'Good';
  if (evalBeforeMover >= 320 && evalAfterMover <= 80 && cpLoss >= 200) return 'Missed Win';
  if (cpLoss <= 120) return 'Inaccuracy';
  if (cpLoss <= 240) return 'Mistake';
  return 'Blunder';
}

function cpLossToAccuracy(avgCpLoss: number): number {
  const raw = 103.1668 * Math.exp(-0.0042 * avgCpLoss) - 3.1668;
  return Math.max(5, Math.min(100, Math.round(raw)));
}

function emptyCounts(): Record<MoveClassification, number> {
  return {
    Brilliant: 0,
    Best: 0,
    Excellent: 0,
    Good: 0,
    Inaccuracy: 0,
    Mistake: 0,
    Blunder: 0,
    'Missed Win': 0,
  };
}

export function reviewGameHistory(startFen: string, sanMoves: string[]): GameReviewReport {
  const chess = new Chess(startFen);
  const moves: AnalyzedMove[] = [];
  const counts = { w: emptyCounts(), b: emptyCounts() };
  let wLossSum = 0;
  let wCount = 0;
  let bLossSum = 0;
  let bCount = 0;

  let prevAnalysis = analyzePosition(chess.fen(), 2, 100, 1, false, false);

  for (let i = 0; i < sanMoves.length; i++) {
    const turn = chess.turn();
    const moveNumber = Math.floor(i / 2) + 1;
    const evalBeforeWhite = prevAnalysis.bestMove?.scoreCp ?? 0;
    const bestMoveBefore = prevAnalysis.bestMove;

    const applied = chess.move(sanMoves[i]);
    if (!applied) break;

    const afterFen = chess.fen();
    const afterAnalysis = analyzePosition(afterFen, 2, 100, 1, false, false);
    const evalAfterWhite = chess.isCheckmate()
      ? turn === 'w'
        ? 15000
        : -15000
      : chess.isDraw()
        ? 0
        : (afterAnalysis.bestMove?.scoreCp ?? 0);

    const sign = turn === 'w' ? 1 : -1;
    const evalBeforeMover = Math.max(-1200, Math.min(1200, evalBeforeWhite * sign));
    const evalAfterMover = Math.max(-1200, Math.min(1200, evalAfterWhite * sign));
    const isEngineBest = bestMoveBefore ? bestMoveBefore.san === applied.san : true;
    const cpLoss = isEngineBest ? 0 : Math.max(0, Math.round(evalBeforeMover - evalAfterMover));

    const isSacrifice =
      !applied.captured &&
      (applied.piece === 'q' ||
        applied.piece === 'r' ||
        applied.piece === 'n' ||
        applied.piece === 'b') &&
      applied.san.includes('+');

    const classification = classifyMove(
      cpLoss,
      evalBeforeMover,
      evalAfterMover,
      isEngineBest,
      isSacrifice
    );

    counts[turn][classification]++;
    if (turn === 'w') {
      wLossSum += cpLoss;
      wCount++;
    } else {
      bLossSum += cpLoss;
      bCount++;
    }

    moves.push({
      ply: i + 1,
      moveNumber,
      color: turn,
      san: applied.san,
      from: applied.from,
      to: applied.to,
      fenAfter: afterFen,
      evalBeforeCp: Math.max(-1500, Math.min(1500, evalBeforeWhite)),
      evalAfterCp: Math.max(-1500, Math.min(1500, evalAfterWhite)),
      cpLoss,
      bestMoveSan: bestMoveBefore?.san ?? applied.san,
      classification,
    });

    prevAnalysis = afterAnalysis;
  }

  const whiteAccuracy = wCount > 0 ? cpLossToAccuracy(wLossSum / wCount) : 100;
  const blackAccuracy = bCount > 0 ? cpLossToAccuracy(bLossSum / bCount) : 100;

  const totalBlunders = counts.w.Blunder + counts.b.Blunder;
  const summary =
    totalBlunders === 0
      ? 'Clean, disciplined contest with strong tactical awareness from both sides.'
      : `Engine review identified ${totalBlunders} critical blunder${totalBlunders > 1 ? 's' : ''}. Click any move below to inspect the best engine alternative.`;

  return {
    whiteAccuracy,
    blackAccuracy,
    moves,
    counts,
    summary,
  };
}
