import type { DifficultyId } from '../types/chess';
import {
  analyzePosition,
  chooseDifficultyMove,
  reviewGameHistory,
} from './searchEngine';

type WorkerRequest =
  | {
      id: number;
      type: 'analyze';
      fen: string;
      depth: number;
      maxTimeMs: number;
      multiPv: number;
      includeThreat: boolean;
    }
  | { id: number; type: 'play'; fen: string; difficulty: DifficultyId }
  | { id: number; type: 'review'; startFen: string; sanMoves: string[] };

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const req = e.data;
  try {
    if (req.type === 'analyze') {
      const result = analyzePosition(
        req.fen,
        req.depth,
        req.maxTimeMs,
        req.multiPv,
        req.includeThreat
      );
      self.postMessage({ id: req.id, ok: true, result });
    } else if (req.type === 'play') {
      const result = chooseDifficultyMove(req.fen, req.difficulty);
      self.postMessage({ id: req.id, ok: true, result });
    } else if (req.type === 'review') {
      const result = reviewGameHistory(req.startFen, req.sanMoves);
      self.postMessage({ id: req.id, ok: true, result });
    }
  } catch (err) {
    self.postMessage({
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : 'Engine computation failed',
    });
  }
};
