import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePosition } from '../src/engine/searchEngine';
import {
  buildProgressiveHint,
  computeThreatOverlay,
  formatEvalScore,
} from '../src/engine/tacticsAnalyzer';
import { detectOpening } from '../src/data/openings';
import { computePuzzleStreakSummary } from '../src/utils/puzzleStreak';

test('formatEvalScore formats centipawns and mate scores accurately', () => {
  assert.equal(formatEvalScore(150, null), '+1.5');
  assert.equal(formatEvalScore(-230, null), '-2.3');
  assert.equal(formatEvalScore(0, 2), '+M2');
  assert.equal(formatEvalScore(0, -3), '-M3');
});

test('computeThreatOverlay and buildProgressiveHint work from analyzed position', () => {
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  const overlay = computeThreatOverlay(fen, 'w');
  assert.ok(Array.isArray(overlay.hangingSquares));

  const analysis = analyzePosition(fen, 2, 120, 2, true);
  const hint1 = buildProgressiveHint(fen, analysis, 1);
  const hint5 = buildProgressiveHint(fen, analysis, 5);
  assert.ok(hint1);
  assert.ok(hint5);
  assert.equal(hint1.level, 1);
  assert.equal(hint5.level, 5);
  assert.equal(hint5.san, analysis.bestMove?.san);
});

test('detectOpening identifies classic Ruy Lopez / Italian lines and puzzle streak computes consecutive days', () => {
  const opening = detectOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
  assert.ok(opening);
  assert.match(opening.name, /Ruy Lopez|Spanish/i);

  const streak = computePuzzleStreakSummary(['2026-11-27', '2026-11-28', '2026-11-29'], '2026-11-29');
  assert.equal(streak.currentDays, 3);
  assert.equal(streak.bestDays, 3);
  assert.equal(streak.solvedToday, true);
});
