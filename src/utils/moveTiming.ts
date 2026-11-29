import type { Color } from 'chess.js';

export interface MoveTimingLogEntry {
  ply: number;
  moveNumber: number;
  color: Color;
  san: string;
  durationMs: number;
}

export interface SidePacingMetrics {
  movesCount: number;
  totalMs: number;
  avgMs: number;
  fastestMs: number | null;
  slowestMs: number | null;
}

export interface MovePacingSummary {
  entries: MoveTimingLogEntry[];
  maxDurationMs: number;
  totalDurationMs: number;
  white: SidePacingMetrics;
  black: SidePacingMetrics;
}

/**
 * Formats a move duration in milliseconds into a compact human-readable label.
 */
export function formatMoveDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0.0s';
  if (ms < 1000) {
    return `${Math.max(10, Math.round(ms))}ms`;
  }
  const totalSec = ms / 1000;
  if (totalSec < 60) {
    return `${totalSec.toFixed(1)}s`;
  }
  const mins = Math.floor(totalSec / 60);
  const remSec = Math.round(totalSec % 60);
  return `${mins}m ${remSec.toString().padStart(2, '0')}s`;
}

function summarizeSide(durations: number[]): SidePacingMetrics {
  if (durations.length === 0) {
    return {
      movesCount: 0,
      totalMs: 0,
      avgMs: 0,
      fastestMs: null,
      slowestMs: null,
    };
  }
  let totalMs = 0;
  let fastestMs = durations[0];
  let slowestMs = durations[0];
  for (const d of durations) {
    totalMs += d;
    if (d < fastestMs) fastestMs = d;
    if (d > slowestMs) slowestMs = d;
  }
  return {
    movesCount: durations.length,
    totalMs,
    avgMs: Math.round(totalMs / durations.length),
    fastestMs,
    slowestMs,
  };
}

/**
 * Computes per-ply pacing entries and White/Black aggregate statistics.
 */
export function computeMovePacingSummary(
  sanHistory: string[],
  moveTimesMs: number[],
  startTurn: Color = 'w'
): MovePacingSummary {
  const entries: MoveTimingLogEntry[] = [];
  const whiteDurations: number[] = [];
  const blackDurations: number[] = [];
  let maxDurationMs = 1;
  let totalDurationMs = 0;

  for (let i = 0; i < sanHistory.length; i++) {
    const color: Color =
      i % 2 === 0 ? startTurn : startTurn === 'w' ? 'b' : 'w';
    const raw = moveTimesMs[i];
    const durationMs =
      typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;

    if (durationMs > 0) {
      if (durationMs > maxDurationMs) maxDurationMs = durationMs;
      totalDurationMs += durationMs;
      if (color === 'w') whiteDurations.push(durationMs);
      else blackDurations.push(durationMs);
    }

    entries.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color,
      san: sanHistory[i],
      durationMs,
    });
  }

  return {
    entries,
    maxDurationMs,
    totalDurationMs,
    white: summarizeSide(whiteDurations),
    black: summarizeSide(blackDurations),
  };
}
