import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { DailyPuzzleSolveDoc, PlayerProfile } from '../types/chess';
import { db, handleFirestoreError, OperationType } from './client';

function sanitizeString(input: string, maxLen: number, fallback = ''): string {
  const cleaned = input.trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

export async function submitDailyPuzzleSolve(params: {
  dateKey: string;
  puzzleId: string;
  profile: PlayerProfile;
  solveTimeMs: number;
  mistakes: number;
}): Promise<DailyPuzzleSolveDoc> {
  const safeDateKey = params.dateKey.trim().slice(0, 10);
  const safePuzzleId = sanitizeString(params.puzzleId, 64, 'puz-back-rank-1');
  const solveId = `${safeDateKey}_${params.profile.uid}`;
  const path = `dailyPuzzleSolves/${solveId}`;
  const ref = doc(db, 'dailyPuzzleSolves', solveId);

  // Enforce once-per-day immutability gracefully: return existing record if already submitted today
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      return existingSnap.data() as DailyPuzzleSolveDoc;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const boundedTimeMs = Math.max(200, Math.min(3600000, Math.round(params.solveTimeMs)));
  const boundedMistakes = Math.max(0, Math.min(100, Math.round(params.mistakes)));

  const record: DailyPuzzleSolveDoc = {
    solveId,
    dateKey: safeDateKey,
    puzzleId: safePuzzleId,
    uid: params.profile.uid,
    displayName: sanitizeString(params.profile.displayName, 48, 'Chess Player'),
    photoURL: sanitizeString(params.profile.photoURL, 500, ''),
    solveTimeMs: boundedTimeMs,
    mistakes: boundedMistakes,
    isPublic: true,
    solvedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, record);
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToDailyPuzzleLeaderboard(
  dateKey: string,
  onData: (solves: DailyPuzzleSolveDoc[]) => void
): Unsubscribe {
  const path = 'dailyPuzzleSolves';
  const q = query(
    collection(db, 'dailyPuzzleSolves'),
    where('isPublic', '==', true),
    where('dateKey', '==', dateKey),
    limit(100)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as DailyPuzzleSolveDoc)
        .sort((a, b) => {
          if (a.solveTimeMs !== b.solveTimeMs) return a.solveTimeMs - b.solveTimeMs;
          if (a.mistakes !== b.mistakes) return a.mistakes - b.mistakes;
          const ta = (a.solvedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          const tb = (b.solvedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          return ta - tb;
        });
      onData(list);
    },
    (error) => {
      console.warn(`[Firestore ${OperationType.LIST} ${path}]`, error);
    }
  );
}
