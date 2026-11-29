import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMovePacingSummary,
  formatMoveDurationMs,
} from '../src/utils/moveTiming';

test('formatMoveDurationMs formats sub-second, seconds, and minutes cleanly', () => {
  assert.equal(formatMoveDurationMs(0), '0.0s');
  assert.equal(formatMoveDurationMs(140), '140ms');
  assert.equal(formatMoveDurationMs(1500), '1.5s');
  assert.equal(formatMoveDurationMs(64000), '1m 04s');
});

test('computeMovePacingSummary computes per-side averages, totals, and slowest move', () => {
  const san = ['e4', 'e5', 'Nf3', 'Nc6'];
  const times = [400, 1200, 800, 2400];
  const summary = computeMovePacingSummary(san, times, 'w');

  assert.equal(summary.entries.length, 4);
  assert.equal(summary.totalDurationMs, 4800);
  assert.equal(summary.maxDurationMs, 2400);
  assert.equal(summary.white.movesCount, 2);
  assert.equal(summary.white.avgMs, 600);
  assert.equal(summary.white.fastestMs, 400);
  assert.equal(summary.white.slowestMs, 800);
  assert.equal(summary.black.movesCount, 2);
  assert.equal(summary.black.avgMs, 1800);
  assert.equal(summary.black.fastestMs, 1200);
  assert.equal(summary.black.slowestMs, 2400);
});

test('computeMovePacingSummary respects black-to-move custom FEN start turn', () => {
  const summary = computeMovePacingSummary(['e5', 'Nf3'], [900, 300], 'b');
  assert.equal(summary.entries[0].color, 'b');
  assert.equal(summary.entries[1].color, 'w');
  assert.equal(summary.black.avgMs, 900);
  assert.equal(summary.white.avgMs, 300);
});
