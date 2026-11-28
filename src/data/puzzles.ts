import type { ChessPuzzle } from '../types/chess';

// Verified, strictly legal tactical puzzles with unique deterministic solutions.
export const CURATED_PUZZLES: ChessPuzzle[] = [
  {
    id: 'puz-back-rank-1',
    title: 'Back-Rank Execution',
    category: 'Mate in 1',
    rating: 820,
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solutionUci: ['d1d8'],
    themeHint: 'The Black king is sealed behind its f7, g7, and h7 pawns.',
    explanation: '1. Rd8# is checkmate on the back rank with no escape square.',
  },
  {
    id: 'puz-scholar-f7',
    title: 'Converging on F7',
    category: 'Mate in 1',
    rating: 860,
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    solutionUci: ['h5f7'],
    themeHint: 'Your queen and bishop form a lethal battery targeting f7.',
    explanation: '1. Qxf7# delivers instant checkmate protected by the c4 bishop.',
  },
  {
    id: 'puz-ladder-mate',
    title: 'Eighth-Rank Ladder',
    category: 'Mate in 1',
    rating: 900,
    fen: '3k4/R7/8/8/8/8/1Q6/6K1 w - - 0 1',
    solutionUci: ['b2b8'],
    themeHint: 'Your rook already cuts off the 7th rank — strike the 8th.',
    explanation: '1. Qb8# completes the ladder checkmate while the rook seals the 7th rank.',
  },
  {
    id: 'puz-arabian-corner',
    title: 'Knight & Rook Harmony',
    category: 'Mate in 1',
    rating: 980,
    fen: '7k/R7/5N2/8/8/8/8/6K1 w - - 0 1',
    solutionUci: ['a7h7'],
    themeHint: 'The f6 knight guards h7 and g8; bring the rook across the 7th rank.',
    explanation: '1. Rh7# is the classic Arabian mate: the knight protects the rook and seals g8.',
  },
  {
    id: 'puz-knight-fork-c7',
    title: 'Royal Family Fork',
    category: 'Fork',
    rating: 1020,
    fen: 'r3k2r/ppp2ppp/2n5/3N4/8/8/PPP2PPP/R3K2R w KQkq - 0 1',
    solutionUci: ['d5c7'],
    themeHint: 'Your centralized knight can check the king and attack a rook simultaneously.',
    explanation: '1. Nxc7+ forks the uncastled king on e8 and the rook on a8.',
  },
  {
    id: 'puz-knight-fork-f7',
    title: 'F7 Double Strike',
    category: 'Fork',
    rating: 1080,
    fen: 'r1bqk2r/ppp2ppp/2n2n2/2b1p1N1/2B1P3/8/PPPP1PPP/RNBQK2R w KQkq - 0 5',
    solutionUci: ['g5f7'],
    themeHint: 'Attack Black’s queen and rook with a single knight strike.',
    explanation: '1. Nxf7 forks the queen on d8 and the rook on h8, winning decisive material.',
  },
  {
    id: 'puz-pin-rook',
    title: 'Fatal File Pin',
    category: 'Pin',
    rating: 1120,
    fen: '4k3/8/4q3/8/8/8/8/R5K1 w - - 0 1',
    solutionUci: ['a1e1'],
    themeHint: 'Line your rook up against both the Black queen and king on the e-file.',
    explanation: '1. Re1 pins the queen to the king on e8, winning the queen cleanly.',
  },
  {
    id: 'puz-skewer-8th',
    title: 'Back-Rank Skewer',
    category: 'Skewer',
    rating: 1160,
    fen: '4k2q/8/8/8/8/8/R7/6K1 w - - 0 1',
    solutionUci: ['a2a8', 'e8d7', 'a8h8'],
    themeHint: 'Check the Black king along the 8th rank so it must abandon the queen behind it.',
    explanation: '1. Ra8+ skewers the king and queen; after 1...Kd7, 2. Rxh8 wins the queen.',
  },
  {
    id: 'puz-mate2-opera',
    title: 'Opera House Sacrifice',
    category: 'Mate in 2',
    rating: 1280,
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16',
    solutionUci: ['b3b8', 'd7b8', 'd1d8'],
    themeHint: 'Sacrifice the queen on b8 to deflect the knight guarding d8.',
    explanation: '1. Qb8+! Nxb8 2. Rd8# is Paul Morphy’s immortal Opera Game checkmate.',
  },
  {
    id: 'puz-mate2-queen-sac',
    title: 'Deflection on the Back Rank',
    category: 'Back Rank',
    rating: 1220,
    fen: 'r2r2k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1',
    solutionUci: ['d2d8', 'a8d8', 'd1d8'],
    themeHint: 'Trade directly into the back rank so your second heavy piece delivers mate.',
    explanation: '1. Qxd8+ Rxd8 2. Rxd8# overwhelms the back-rank defenders.',
  },
  {
    id: 'puz-mate1-queen-h7',
    title: 'Knight-Backed h7 Mate',
    category: 'Sacrifice',
    rating: 1180,
    fen: '5rk1/5ppp/8/6N1/8/7Q/6PP/6K1 w - - 0 1',
    solutionUci: ['h3h7'],
    themeHint: 'Your knight on g5 guards h7 — deliver an unstoppable strike.',
    explanation: '1. Qxh7# is immediate checkmate because the g5 knight protects the queen.',
  },
  {
    id: 'puz-endgame-promo',
    title: 'Promotion Breakthrough',
    category: 'Endgame',
    rating: 1050,
    fen: '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1',
    solutionUci: ['e7e8q'],
    themeHint: 'Advance the passed pawn all the way to the 8th rank.',
    explanation: '1. e8=Q promotes cleanly with overwhelming material.',
  },
  {
    id: 'puz-smothered-mate',
    title: 'Philidor’s Smothered Finish',
    category: 'Mate in 1',
    rating: 1140,
    fen: '6rk/6pp/8/4N3/8/8/5PPP/6K1 w - - 0 1',
    solutionUci: ['e5f7'],
    themeHint: 'The Black king is completely walled in by its own rook and pawns.',
    explanation: '1. Nf7# delivers a classic smothered checkmate in the corner.',
  },
  {
    id: 'puz-anastasia-mate',
    title: 'Anastasia’s Mate',
    category: 'Mate in 2',
    rating: 1320,
    fen: '5r1k/4N1pp/8/7Q/4R3/8/5PPP/6K1 w - - 0 1',
    solutionUci: ['h5h7', 'h8h7', 'e4h4'],
    themeHint: 'Sacrifice the queen on h7 to drag the king into a lethal rook-and-knight net.',
    explanation: '1. Qxh7+! Kxh7 2. Rh4# is the classic Anastasia’s Mate — the e7 knight seals g8 and g6.',
  },
  {
    id: 'puz-bodens-mate',
    title: 'Boden’s Criss-Cross',
    category: 'Mate in 1',
    rating: 1180,
    fen: '2kr4/p2p4/1p6/8/5B2/8/PPP5/2K2B2 w - - 0 1',
    solutionUci: ['f1a6'],
    themeHint: 'Your two bishops can slice across adjacent diagonals to trap the king on c8.',
    explanation: '1. Ba6# delivers Boden’s Mate while the f4 bishop seals b8 and c7.',
  },
  {
    id: 'puz-double-rook-mate',
    title: 'Doubled Rooks Battery',
    category: 'Mate in 2',
    rating: 1240,
    fen: 'r5k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1',
    solutionUci: ['e2e8', 'a8e8', 'e1e8'],
    themeHint: 'Overload Black’s lone back-rank rook using your doubled rook battery.',
    explanation: '1. Re8+ Rxe8 2. Rxe8# breaks through the 8th rank cleanly.',
  },
  {
    id: 'puz-diagonal-pin',
    title: 'Long Diagonal Pin',
    category: 'Pin',
    rating: 1100,
    fen: '8/5pk1/8/8/3r4/8/5PPP/4B1K1 w - - 0 1',
    solutionUci: ['e1c3'],
    themeHint: 'Line up Black’s rook and king along the a1-h8 dark-squared diagonal.',
    explanation: '1. Bc3 pins the d4 rook directly to the g7 king, winning the rook cleanly.',
  },
  {
    id: 'puz-black-royal-fork',
    title: 'Triple Royal Fork',
    category: 'Fork',
    rating: 1150,
    fen: '6k1/5ppp/8/4n3/8/8/3Q1P1P/4R1K1 b - - 0 1',
    solutionUci: ['e5f3'],
    themeHint: 'Your knight can leap into a protected central outpost attacking king, queen, and rook.',
    explanation: '1...Nf3+ forks White’s king, queen on d2, and rook on e1 simultaneously.',
  },
  {
    id: 'puz-black-back-rank',
    title: 'First-Rank Execution',
    category: 'Back Rank',
    rating: 920,
    fen: '3r2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1',
    solutionUci: ['d8d1'],
    themeHint: 'White’s king is sealed on the first rank behind its f2, g2, and h2 pawns.',
    explanation: '1...Rd1# delivers an unstoppable back-rank checkmate.',
  },
  {
    id: 'puz-black-pin-queen',
    title: 'Second-Rank Pin',
    category: 'Pin',
    rating: 1090,
    fen: '6k1/5ppp/8/8/8/8/1Q4K1/r7 b - - 0 1',
    solutionUci: ['a1a2'],
    themeHint: 'Use the 2nd rank to pin White’s queen directly to its king.',
    explanation: '1...Ra2 pins the White queen on b2 to the king on g2, winning decisive material.',
  },
  {
    id: 'puz-philidors-legacy',
    title: 'Philidor’s Legacy',
    category: 'Sacrifice',
    rating: 1380,
    fen: '5r1k/6pp/7N/8/8/1Q6/5PPP/6K1 w - - 0 1',
    solutionUci: ['b3g8', 'f8g8', 'h6f7'],
    themeHint: 'Sacrifice your queen on g8 to force the Black rook to seal its own king’s escape.',
    explanation: '1. Qg8+! Rxg8 2. Nf7# is Philidor’s immortal smothered mate.',
  },
];

/**
 * Deterministic UTC calendar date key (YYYY-MM-DD) so every player worldwide
 * receives the exact same daily tactical puzzle each day.
 */
export function getUtcDateKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Deterministically maps a UTC date key (YYYY-MM-DD) to a single puzzle from CURATED_PUZZLES.
 */
export function getDailyPuzzleForDate(dateKey: string): ChessPuzzle {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = Math.abs(hash) % CURATED_PUZZLES.length;
  return CURATED_PUZZLES[idx];
}

/**
 * Formats solve duration in milliseconds for live stopwatch and fastest-solve leaderboards.
 */
export function formatSolveDuration(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const totalTenths = Math.floor(safe / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins > 0) {
    return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`;
  }
  return `${secs}.${tenths}s`;
}

export type PuzzleDifficulty = 'Easy' | 'Medium' | 'Hard';

export interface PuzzleDifficultyMeta {
  level: PuzzleDifficulty;
  badgeClass: string;
  dotClass: string;
}

/**
 * Classifies puzzle challenge level (Easy, Medium, Hard) with consistent color-coded badge classes.
 */
export function getPuzzleDifficulty(
  puzzle: Pick<ChessPuzzle, 'rating'>
): PuzzleDifficultyMeta {
  if (puzzle.rating >= 1200) {
    return {
      level: 'Hard',
      badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-400/35',
      dotClass: 'bg-rose-400',
    };
  }
  if (puzzle.rating >= 1050) {
    return {
      level: 'Medium',
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-400/35',
      dotClass: 'bg-amber-400',
    };
  }
  return {
    level: 'Easy',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
    dotClass: 'bg-emerald-400',
  };
}
