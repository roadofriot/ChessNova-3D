import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type {
  EngineAnalysisResult,
  EngineLine,
  ProgressiveHint,
  ThreatOverlay,
} from '../types/chess';

const PIECE_NAME: Record<PieceSymbol, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export function formatEvalScore(scoreCp: number, mateIn: number | null): string {
  if (mateIn !== null) {
    return mateIn > 0 ? `+M${mateIn}` : `-M${Math.abs(mateIn)}`;
  }
  const pawns = scoreCp / 100;
  const sign = pawns > 0.05 ? '+' : '';
  return `${sign}${pawns.toFixed(1)}`;
}

function getZoneName(sq: Square): string {
  const file = sq[0];
  const rank = parseInt(sq[1], 10);
  const horizontal =
    file === 'a' || file === 'b' || file === 'c'
      ? 'queenside'
      : file === 'f' || file === 'g' || file === 'h'
        ? 'kingside'
        : 'center';
  if (rank >= 7) return `the opponent's back rank (${horizontal})`;
  if (rank <= 2) return `the back ranks (${horizontal})`;
  return `the ${horizontal}`;
}

function allSquares(): Square[] {
  const res: Square[] = [];
  for (const r of RANKS) {
    for (const f of FILES) {
      res.push(`${f}${r}` as Square);
    }
  }
  return res;
}

export function computeThreatOverlay(fen: string, perspectiveColor: Color): ThreatOverlay {
  const chess = new Chess(fen);
  const opp: Color = perspectiveColor === 'w' ? 'b' : 'w';
  const attackedByOpponent: Square[] = [];
  const defendedByPlayer: Square[] = [];
  const hangingSquares: Square[] = [];

  for (const sq of allSquares()) {
    const piece = chess.get(sq);
    const oppAttacks = chess.isAttacked(sq, opp);
    const myDefends = chess.isAttacked(sq, perspectiveColor);

    if (piece && piece.color === perspectiveColor) {
      if (oppAttacks && !myDefends && piece.type !== 'k') {
        hangingSquares.push(sq);
      } else if (oppAttacks) {
        attackedByOpponent.push(sq);
      } else if (myDefends) {
        defendedByPlayer.push(sq);
      }
    } else if (!piece && oppAttacks && !myDefends) {
      attackedByOpponent.push(sq);
    }
  }

  return { attackedByOpponent, defendedByPlayer, hangingSquares };
}

interface TacticDetection {
  tag: string;
  ideaSentence: string;
  detailedSentence: string;
}

function detectMoveTactic(fen: string, bestLine: EngineLine): TacticDetection {
  const before = new Chess(fen);
  const mover = before.turn();
  const opp: Color = mover === 'w' ? 'b' : 'w';
  const movingPiece = before.get(bestLine.from);
  const capturedPiece = before.get(bestLine.to);

  const after = new Chess(fen);
  const applied = after.move({
    from: bestLine.from,
    to: bestLine.to,
    promotion: bestLine.promotion,
  });

  if (!applied || !movingPiece) {
    return {
      tag: 'Positional Improvement',
      ideaSentence: 'Improve piece coordination and control key central squares.',
      detailedSentence: `Play ${bestLine.san} to maintain the strongest balance according to engine analysis.`,
    };
  }

  // 1. Checkmate or Forced Mate
  if (after.isCheckmate()) {
    return {
      tag: 'Checkmate',
      ideaSentence: 'Look for an immediate checkmating blow against the enemy king.',
      detailedSentence: `Play ${bestLine.san} — this delivers immediate checkmate!`,
    };
  }

  if (bestLine.mateIn !== null && ((mover === 'w' && bestLine.mateIn > 0) || (mover === 'b' && bestLine.mateIn < 0))) {
    const n = Math.abs(bestLine.mateIn);
    return {
      tag: `Mate in ${n}`,
      ideaSentence: `A forcing mating sequence in ${n} move${n > 1 ? 's' : ''} is available.`,
      detailedSentence: `Play ${bestLine.san} to initiate a forced checkmate in ${n}.`,
    };
  }

  // 2. Pawn Promotion
  if (applied.promotion) {
    return {
      tag: 'Promotion',
      ideaSentence: 'Push your passed pawn to promote and seize decisive material.',
      detailedSentence: `Play ${bestLine.san} to promote your pawn into a ${PIECE_NAME[applied.promotion]}.`,
    };
  }

  // 3. Castling
  if (applied.san === 'O-O' || applied.san === 'O-O-O') {
    return {
      tag: 'King Safety',
      ideaSentence: 'Tuck your king to safety and activate your rook.',
      detailedSentence: `Play ${bestLine.san} to shelter your king and connect your rooks.`,
    };
  }

  // 4. Fork detection: after the move, does the moved piece attack >= 2 valuable opponent pieces?
  const probeSameTurn = new Chess(after.fen());
  const parts = probeSameTurn.fen().split(' ');
  parts[1] = mover;
  parts[3] = '-';
  let attackedTargets: Array<{ sq: Square; type: PieceSymbol }> = [];
  try {
    const attackProbe = new Chess(parts.join(' '));
    const pseudoAttacks = attackProbe.moves({ square: bestLine.to, verbose: true });
    for (const pm of pseudoAttacks) {
      const target = after.get(pm.to);
      if (target && target.color === opp && PIECE_VALUE[target.type] >= 3) {
        attackedTargets.push({ sq: pm.to, type: target.type });
      }
    }
  } catch {
    attackedTargets = [];
  }

  // Also check if delivering check counts as attacking the King
  if (after.isCheck() && !attackedTargets.some((t) => t.type === 'k')) {
    for (const sq of allSquares()) {
      const p = after.get(sq);
      if (p && p.color === opp && p.type === 'k') {
        attackedTargets.unshift({ sq, type: 'k' });
        break;
      }
    }
  }

  if (attackedTargets.length >= 2) {
    const t1 = `${PIECE_NAME[attackedTargets[0].type]} on ${attackedTargets[0].sq}`;
    const t2 = `${PIECE_NAME[attackedTargets[1].type]} on ${attackedTargets[1].sq}`;
    return {
      tag: 'Double Attack / Fork',
      ideaSentence: 'This move creates a double attack (fork) targeting two valuable pieces at once.',
      detailedSentence: `Play ${bestLine.san}. Your ${PIECE_NAME[movingPiece.type]} simultaneously threatens the ${t1} and the ${t2}.`,
    };
  }

  // 5. Winning Capture
  if (capturedPiece) {
    const undefended = !before.isAttacked(bestLine.to, opp);
    if (undefended || PIECE_VALUE[capturedPiece.type] > PIECE_VALUE[movingPiece.type]) {
      return {
        tag: 'Material Gain',
        ideaSentence: `Capture an undefended or higher-value ${PIECE_NAME[capturedPiece.type].toLowerCase()}.`,
        detailedSentence: `Play ${bestLine.san} to win the ${PIECE_NAME[capturedPiece.type].toLowerCase()} on ${bestLine.to} cleanly.`,
      };
    }
    return {
      tag: 'Favorable Exchange',
      ideaSentence: 'Initiate a tactical capture to simplify or remove a key defender.',
      detailedSentence: `Play ${bestLine.san} to capture on ${bestLine.to} and seize the initiative.`,
    };
  }

  // 6. Forcing Check
  if (after.isCheck()) {
    return {
      tag: 'Forcing Check',
      ideaSentence: 'Deliver a forcing check to seize tempo and disrupt the enemy king.',
      detailedSentence: `Play ${bestLine.san} with check, restricting your opponent's replies.`,
    };
  }

  // 7. Rescue hanging piece
  if (before.isAttacked(bestLine.from, opp) && !after.isAttacked(bestLine.to, opp)) {
    return {
      tag: 'Defensive Retreat',
      ideaSentence: 'Save a threatened piece by relocating it to a safer, active square.',
      detailedSentence: `Play ${bestLine.san} to move your ${PIECE_NAME[movingPiece.type].toLowerCase()} out of danger.`,
    };
  }

  // 8. Development / Center Control
  const isCenter = ['d4', 'd5', 'e4', 'e5', 'c4', 'c5', 'f4', 'f5'].includes(bestLine.to);
  if (isCenter) {
    return {
      tag: 'Central Control',
      ideaSentence: 'Claim central space and open active lines for your pieces.',
      detailedSentence: `Play ${bestLine.san} to strengthen central control and piece mobility.`,
    };
  }

  return {
    tag: 'Positional Initiative',
    ideaSentence: 'Improve piece activity and prepare a coordinated plan.',
    detailedSentence: `Play ${bestLine.san} to place your ${PIECE_NAME[movingPiece.type].toLowerCase()} on a more influential square.`,
  };
}

export function buildProgressiveHint(
  fen: string,
  analysis: EngineAnalysisResult,
  level: 1 | 2 | 3 | 4 | 5 = 1
): ProgressiveHint | null {
  const best = analysis.bestMove;
  if (!best) return null;

  const chess = new Chess(fen);
  const piece = chess.get(best.from);
  if (!piece) return null;

  const tactic = detectMoveTactic(fen, best);
  const zone = getZoneName(best.to);
  const scoreLabel = formatEvalScore(best.scoreCp, best.mateIn);

  return {
    level,
    zoneText: `Focus your attention on ${zone}.`,
    pieceText: `Your ${PIECE_NAME[piece.type]} on ${best.from} plays the pivotal role here.`,
    targetSquareText: `Look closely at the ${best.to} square as your destination.`,
    tacticalIdeaText: `${tactic.tag}: ${tactic.ideaSentence}`,
    fullMoveText: `${tactic.detailedSentence}${best.pvSan.length > 1 ? ` Engine line: ${best.pvSan.slice(0, 4).join(' ')}.` : ''}`,
    from: best.from,
    to: best.to,
    san: best.san,
    pieceType: piece.type,
    pieceColor: piece.color,
    tacticTag: tactic.tag,
    pvSan: best.pvSan,
    scoreLabel,
  };
}

export function answerCoachQuestion(
  questionId: 'best' | 'threat' | 'position' | 'tactics' | 'lastMove',
  fen: string,
  analysis: EngineAnalysisResult,
  lastMoveSan: string | null,
  openingName: string | null
): { text: string; evalTag: string; pvLine?: string } {
  const chess = new Chess(fen);
  const turn = chess.turn();
  const sideLabel = turn === 'w' ? 'White' : 'Black';
  const best = analysis.bestMove;
  const evalTag = best ? formatEvalScore(best.scoreCp, best.mateIn) : '0.0';

  if (questionId === 'best') {
    if (!best) {
      return { text: 'No legal moves remain in this position.', evalTag };
    }
    const tactic = detectMoveTactic(fen, best);
    const altText =
      analysis.lines.length > 1
        ? ` Secondary candidate: ${analysis.lines[1].san} (${formatEvalScore(analysis.lines[1].scoreCp, analysis.lines[1].mateIn)}).`
        : '';
    return {
      text: `${tactic.detailedSentence}${altText}`,
      evalTag,
      pvLine: best.pvSan.join(' '),
    };
  }

  if (questionId === 'threat') {
    const threat = analysis.opponentThreat;
    const overlay = computeThreatOverlay(fen, turn);
    const hangingNote =
      overlay.hangingSquares.length > 0
        ? ` Unprotected pieces detected on: ${overlay.hangingSquares.join(', ')}.`
        : '';

    if (chess.isCheck()) {
      return {
        text: `Your king is currently in check! You must immediately resolve the check.${best ? ` Best defense: ${best.san}.` : ''}`,
        evalTag,
        pvLine: best?.pvSan.join(' '),
      };
    }
    if (!threat) {
      return {
        text: `No immediate forcing threat found if you pass the turn.${hangingNote || ' Your position is currently stable.'}`,
        evalTag,
      };
    }
    return {
      text: `If it were your opponent's turn immediately, their strongest threat is ${threat.san} (${threat.from} → ${threat.to}).${hangingNote}`,
      evalTag,
      pvLine: threat.pvSan.join(' '),
    };
  }

  if (questionId === 'tactics') {
    const overlay = computeThreatOverlay(fen, turn);
    const tactic = best ? detectMoveTactic(fen, best) : null;
    const parts: string[] = [];
    if (overlay.hangingSquares.length > 0) {
      parts.push(`Watch out — your pieces on ${overlay.hangingSquares.join(', ')} are currently undefended.`);
    } else {
      parts.push('All of your pieces are defended or safe from immediate undefended capture.');
    }
    if (tactic && best) {
      parts.push(`Primary tactical motif: ${tactic.tag}. ${tactic.ideaSentence}`);
    }
    return {
      text: parts.join(' '),
      evalTag,
      pvLine: best?.pvSan.join(' '),
    };
  }

  if (questionId === 'lastMove') {
    if (!lastMoveSan) {
      return {
        text: 'No moves have been played yet. Focus on claiming the center (e4/d4) and developing knights before bishops.',
        evalTag,
      };
    }
    const score = best?.scoreCp ?? 0;
    const absPawns = Math.abs(score / 100);
    const leader = score > 35 ? 'White' : score < -35 ? 'Black' : 'neither side';
    const balance =
      leader === 'neither side'
        ? 'The position remains roughly equal after ' + lastMoveSan + '.'
        : `${leader} holds a ${absPawns >= 2 ? 'decisive' : absPawns >= 0.9 ? 'clear' : 'slight'} advantage (${evalTag}) after ${lastMoveSan}.`;
    return {
      text: `${balance}${best ? ` Best continuation for ${sideLabel} is ${best.san}.` : ''}`,
      evalTag,
      pvLine: best?.pvSan.join(' '),
    };
  }

  // 'position' overview
  const score = best?.scoreCp ?? 0;
  const advantage =
    Math.abs(score) < 35
      ? 'The position is dynamically balanced.'
      : score > 0
        ? `White stands better (${evalTag}).`
        : `Black stands better (${evalTag}).`;
  const openStr = openingName ? ` Opening: ${openingName}.` : '';
  const bestStr = best ? ` Engine favors ${best.san} at depth ${analysis.depth}.` : '';
  return {
    text: `${sideLabel} to move. ${advantage}${openStr}${bestStr}`,
    evalTag,
    pvLine: best?.pvSan.join(' '),
  };
}
