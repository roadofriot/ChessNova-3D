import type { SavedGameRecord } from '../types/chess';

const STORAGE_LOCAL_PROFILE_KEY = 'chessnova3d_local_profile_v1';

export interface LocalPlayerIdentity {
  displayName: string;
  bio: string;
  updatedAtIso: string;
}

export interface LocalMatchSummary {
  wins: number;
  draws: number;
  losses: number;
  gamesPlayed: number;
  estimatedRating: number;
}

export const DEFAULT_LOCAL_IDENTITY: LocalPlayerIdentity = {
  displayName: 'ChessNova Player',
  bio: '3D Tactical & Speed Chess Studio',
  updatedAtIso: new Date(0).toISOString(),
};

export function loadLocalPlayerIdentity(): LocalPlayerIdentity {
  try {
    const raw = localStorage.getItem(STORAGE_LOCAL_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalPlayerIdentity>;
      const displayName =
        typeof parsed.displayName === 'string' && parsed.displayName.trim().length > 0
          ? parsed.displayName.trim().slice(0, 48)
          : DEFAULT_LOCAL_IDENTITY.displayName;
      const bio =
        typeof parsed.bio === 'string'
          ? parsed.bio.trim().slice(0, 160)
          : DEFAULT_LOCAL_IDENTITY.bio;
      return {
        displayName,
        bio,
        updatedAtIso: parsed.updatedAtIso ?? DEFAULT_LOCAL_IDENTITY.updatedAtIso,
      };
    }
  } catch {
    // ignore storage read errors
  }
  return { ...DEFAULT_LOCAL_IDENTITY };
}

export function saveLocalPlayerIdentity(
  displayName: string,
  bio: string
): LocalPlayerIdentity {
  const next: LocalPlayerIdentity = {
    displayName: displayName.trim().slice(0, 48) || DEFAULT_LOCAL_IDENTITY.displayName,
    bio: bio.trim().slice(0, 160),
    updatedAtIso: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STORAGE_LOCAL_PROFILE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage write errors
  }
  return next;
}

/**
 * Computes offline match record (W/D/L and local rating estimate) from saved matches
 * so players have full profile analytics even before signing in online.
 */
export function computeLocalMatchSummary(
  savedGames: readonly SavedGameRecord[]
): LocalMatchSummary {
  let wins = 0;
  let draws = 0;
  let losses = 0;

  for (const g of savedGames) {
    if (g.result === '1/2-1/2') {
      draws++;
      continue;
    }
    if (g.mode === 'ai') {
      const playerWon =
        (g.playerColor === 'w' && g.result === '1-0') ||
        (g.playerColor === 'b' && g.result === '0-1');
      if (playerWon) wins++;
      else losses++;
    } else if (g.mode === 'local' || g.mode === 'analysis') {
      draws++;
    }
  }

  const gamesPlayed = wins + draws + losses;
  const ratingDelta = wins * 16 - losses * 12 + draws * 2;
  const estimatedRating = Math.max(800, Math.min(2600, 1200 + ratingDelta));

  return { wins, draws, losses, gamesPlayed, estimatedRating };
}
