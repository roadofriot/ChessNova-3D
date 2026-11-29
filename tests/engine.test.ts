import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  analyzePosition,
  chooseDifficultyMove,
  reviewGameHistory,
} from '../src/engine/searchEngine';
import {
  CORE_DIFFICULTY_IDS,
  DEFAULT_GAME_CONFIG,
  DIFFICULTY_PROFILES,
  TIME_CONTROLS,
  normalizeDifficultyId,
  shouldAutoTapClock,
} from '../src/types/chess';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MIDDLEGAME_FEN = 'r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 8';
const MATE_IN_ONE_FEN = '6k1/5ppp/8/8/8/8/4Q3/6K1 w - - 0 1';

test('normalizeDifficultyId maps legacy and core tiers to Basic, Intermediate, Advanced', () => {
  assert.equal(normalizeDifficultyId('basic'), 'basic');
  assert.equal(normalizeDifficultyId('beginner'), 'basic');
  assert.equal(normalizeDifficultyId('easy'), 'basic');
  assert.equal(normalizeDifficultyId('intermediate'), 'intermediate');
  assert.equal(normalizeDifficultyId('advanced'), 'advanced');
  assert.equal(normalizeDifficultyId('expert'), 'advanced');
  assert.equal(normalizeDifficultyId('master'), 'advanced');
  assert.equal(normalizeDifficultyId('unknown'), 'intermediate');
});

test('CORE_DIFFICULTY_IDS exposes Beginner, Intermediate, and Advanced with fast budgets and 1/2/5m time presets', () => {
  assert.deepEqual([...CORE_DIFFICULTY_IDS], ['basic', 'intermediate', 'advanced']);
  assert.equal(DIFFICULTY_PROFILES.basic.label, 'Beginner');
  assert.equal(DIFFICULTY_PROFILES.intermediate.label, 'Intermediate');
  assert.equal(DIFFICULTY_PROFILES.advanced.label, 'Advanced');
  for (const id of CORE_DIFFICULTY_IDS) {
    assert.ok(DIFFICULTY_PROFILES[id].maxTimeMs <= 250, `${id} budget should be fast`);
  }
  const tcIds = TIME_CONTROLS.map((t) => t.id);
  assert.equal(tcIds.includes('1+0'), true);
  assert.equal(tcIds.includes('2+0'), true);
  assert.equal(tcIds.includes('5+0'), true);
});

test('chooseDifficultyMove returns legal moves rapidly across all core bot tiers', () => {
  for (const id of CORE_DIFFICULTY_IDS) {
    const start = performance.now();
    const result = chooseDifficultyMove(MIDDLEGAME_FEN, id);
    const elapsed = performance.now() - start;

    assert.ok(result.bestMove, `${id} must return a move`);
    const chess = new Chess(MIDDLEGAME_FEN);
    const applied = chess.move({
      from: result.bestMove.from,
      to: result.bestMove.to,
      promotion: result.bestMove.promotion,
    });
    assert.ok(applied, `${id} move must be legal`);
    assert.ok(elapsed < 900, `${id} took ${elapsed.toFixed(1)}ms, expected < 900ms`);
  }
});

test('advanced bot finds mate-in-one immediately', () => {
  const result = chooseDifficultyMove(MATE_IN_ONE_FEN, 'advanced');
  assert.ok(result.bestMove);
  const chess = new Chess(MATE_IN_ONE_FEN);
  chess.move({ from: result.bestMove.from, to: result.bestMove.to });
  assert.equal(chess.isCheckmate(), true);
});

test('analyzePosition and reviewGameHistory evaluate games cleanly', () => {
  const analysis = analyzePosition(START_FEN, 2, 120, 2, true);
  assert.ok(analysis.lines.length >= 1);
  assert.ok(analysis.bestMove);

  const report = reviewGameHistory(START_FEN, ['e4', 'e5', 'Nf3', 'Nc6']);
  assert.equal(report.moves.length, 4);
  assert.ok(report.whiteAccuracy > 0 && report.whiteAccuracy <= 100);
  assert.ok(report.blackAccuracy > 0 && report.blackAccuracy <= 100);
});

test('shouldAutoTapClock ensures bots auto-tap immediately by default while humans get Tap button', () => {
  assert.equal(DEFAULT_GAME_CONFIG.timeControlId, '5+0');
  assert.equal(DEFAULT_GAME_CONFIG.touchClockMode, true);
  assert.equal(DEFAULT_GAME_CONFIG.autoPunchBotClock, true);

  // Human vs Bot: human must tap manually, bot taps immediately with zero delay
  assert.equal(shouldAutoTapClock(DEFAULT_GAME_CONFIG, 'w'), false);
  assert.equal(shouldAutoTapClock(DEFAULT_GAME_CONFIG, 'b'), true);

  // Playing as Black vs White Bot: black human taps manually, white bot auto-taps
  assert.equal(shouldAutoTapClock({ ...DEFAULT_GAME_CONFIG, playerColor: 'b' }, 'b'), false);
  assert.equal(shouldAutoTapClock({ ...DEFAULT_GAME_CONFIG, playerColor: 'b' }, 'w'), true);

  // Multi-Bot: both sides auto-tap by default unless explicitly set to manual
  assert.equal(shouldAutoTapClock({ ...DEFAULT_GAME_CONFIG, mode: 'bot' }, 'w'), true);
  assert.equal(shouldAutoTapClock({ ...DEFAULT_GAME_CONFIG, mode: 'bot' }, 'b'), true);
  assert.equal(
    shouldAutoTapClock({ ...DEFAULT_GAME_CONFIG, mode: 'bot', autoPunchBotClock: false }, 'w'),
    false
  );

  // Local 2P: both human players tap manually
  assert.equal(shouldAutoTapClock({ ...DEFAULT_GAME_CONFIG, mode: 'local' }, 'w'), false);
  assert.equal(shouldAutoTapClock({ ...DEFAULT_GAME_CONFIG, mode: 'local' }, 'b'), false);
});
