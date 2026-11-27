import type {
  DifficultyId,
  EngineAnalysisResult,
  GameReviewReport,
} from '../types/chess';

interface PendingCall<T> {
  resolve: (val: T) => void;
  reject: (err: Error) => void;
  timer: number;
}

class ChessEngineClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingCall<unknown>>();

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./chessEngine.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
        const { id, ok, result, error } = e.data;
        const call = this.pending.get(id);
        if (!call) return;
        window.clearTimeout(call.timer);
        this.pending.delete(id);
        if (ok) call.resolve(result);
        else call.reject(new Error(error || 'Engine error'));
      };
      this.worker.onerror = (err) => {
        this.restart(err.message || 'Worker crashed');
      };
    }
    return this.worker;
  }

  public restart(reason = 'Engine restarted'): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    for (const [, call] of this.pending) {
      window.clearTimeout(call.timer);
      call.reject(new Error(reason));
    }
    this.pending.clear();
  }

  private call<T>(payload: Record<string, unknown>, timeoutMs = 15000): Promise<T> {
    const worker = this.getWorker();
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        this.restart('Engine search timed out');
        reject(new Error('Engine search timed out'));
      }, timeoutMs);

      this.pending.set(id, {
        resolve: resolve as (val: unknown) => void,
        reject,
        timer,
      });

      worker.postMessage({ ...payload, id });
    });
  }

  public analyze(
    fen: string,
    options?: { depth?: number; maxTimeMs?: number; multiPv?: number; includeThreat?: boolean }
  ): Promise<EngineAnalysisResult> {
    return this.call<EngineAnalysisResult>({
      type: 'analyze',
      fen,
      depth: options?.depth ?? 3,
      maxTimeMs: options?.maxTimeMs ?? 550,
      multiPv: options?.multiPv ?? 3,
      includeThreat: options?.includeThreat ?? true,
    });
  }

  public getAiMove(fen: string, difficulty: DifficultyId): Promise<EngineAnalysisResult> {
    return this.call<EngineAnalysisResult>({
      type: 'play',
      fen,
      difficulty,
    });
  }

  public reviewGame(startFen: string, sanMoves: string[]): Promise<GameReviewReport> {
    return this.call<GameReviewReport>(
      {
        type: 'review',
        startFen,
        sanMoves,
      },
      30000
    );
  }
}

export const engineClient = new ChessEngineClient();
