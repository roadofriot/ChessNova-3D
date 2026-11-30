import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  TIME_CONTROLS,
  type BoardThemeId,
  type MatchChatMessage,
  type OnlineMatchDoc,
  type PlayerProfile,
  type ViewDimension,
} from '../types/chess';
import { db, handleFirestoreError, OperationType } from './client';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function sanitizeString(input: string, maxLen: number, fallback = ''): string {
  const cleaned = input.trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function getRankTier(rating: number): { label: string; colorClass: string } {
  if (rating >= 2200) return { label: 'Grandmaster', colorClass: 'text-[#F6C86E]' };
  if (rating >= 1900) return { label: 'Master', colorClass: 'text-amber-300' };
  if (rating >= 1650) return { label: 'Candidate', colorClass: 'text-cyan-300' };
  if (rating >= 1400) return { label: 'Tactician', colorClass: 'text-emerald-300' };
  if (rating >= 1150) return { label: 'Club Player', colorClass: 'text-[#D6D2C9]' };
  return { label: 'Novice', colorClass: 'text-[#9C9990]' };
}

export function calculateEloDeltas(
  whiteRating: number,
  blackRating: number,
  winner: 'w' | 'b' | 'draw',
  kFactor = 32
): { whiteDelta: number; blackDelta: number } {
  const expectedWhite = 1 / (1 + Math.pow(10, (blackRating - whiteRating) / 400));
  const expectedBlack = 1 - expectedWhite;

  const actualWhite = winner === 'w' ? 1 : winner === 'draw' ? 0.5 : 0;
  const actualBlack = 1 - actualWhite;

  const clampDelta = (v: number) => Math.max(-64, Math.min(64, Math.round(v)));
  return {
    whiteDelta: clampDelta(kFactor * (actualWhite - expectedWhite)),
    blackDelta: clampDelta(kFactor * (actualBlack - expectedBlack)),
  };
}

export function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export async function ensurePlayerProfile(
  user: User,
  localPrefs: { theme: BoardThemeId; viewDim: ViewDimension; showCoordinates: boolean }
): Promise<PlayerProfile> {
  const playerPath = `players/${user.uid}`;
  const playerRef = doc(db, 'players', user.uid);

  let profile: PlayerProfile;
  try {
    const snap = await getDoc(playerRef);
    if (snap.exists()) {
      profile = snap.data() as PlayerProfile;
    } else {
      const displayName = sanitizeString(
        user.displayName || user.email?.split('@')[0] || 'Chess Player',
        48,
        'Chess Player'
      );
      const photoURL = sanitizeString(user.photoURL || '', 500, '');
      const initialProfile = {
        uid: user.uid,
        displayName,
        photoURL,
        bio: 'Ready for a match on ChessNova 3D.',
        rating: 1200,
        peakRating: 1200,
        wins: 0,
        losses: 0,
        draws: 0,
        gamesPlayed: 0,
        winStreak: 0,
        bestStreak: 0,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(playerRef, initialProfile);
      profile = { ...initialProfile };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, playerPath);
  }

  // Sync owner-only private account document (strict PII isolation)
  const privatePath = `users/${user.uid}/private/account`;
  try {
    const privateRef = doc(db, 'users', user.uid, 'private', 'account');
    const privSnap = await getDoc(privateRef);
    if (!privSnap.exists()) {
      await setDoc(privateRef, {
        uid: user.uid,
        email: sanitizeString(user.email || '', 160, ''),
        preferredTheme: localPrefs.theme,
        preferredViewDim: localPrefs.viewDim,
        showCoordinates: localPrefs.showCoordinates,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }

  return profile;
}

export async function loadPrivateAccountPrefs(uid: string): Promise<{
  preferredTheme: BoardThemeId;
  preferredViewDim: ViewDimension;
  showCoordinates: boolean;
} | null> {
  const path = `users/${uid}/private/account`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'account'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      preferredTheme: data.preferredTheme as BoardThemeId,
      preferredViewDim: data.preferredViewDim as ViewDimension,
      showCoordinates: Boolean(data.showCoordinates),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncPrivateAccountPrefs(
  uid: string,
  email: string,
  prefs: { theme: BoardThemeId; viewDim: ViewDimension; showCoordinates: boolean }
): Promise<void> {
  const path = `users/${uid}/private/account`;
  try {
    const ref = doc(db, 'users', uid, 'private', 'account');
    await setDoc(ref, {
      uid,
      email: sanitizeString(email, 160, ''),
      preferredTheme: prefs.theme,
      preferredViewDim: prefs.viewDim,
      showCoordinates: prefs.showCoordinates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePlayerProfileInfo(
  uid: string,
  displayName: string,
  bio: string,
  photoURL: string
): Promise<void> {
  const path = `players/${uid}`;
  const cleanName = sanitizeString(displayName, 48, 'Chess Player');
  const cleanBio = sanitizeString(bio, 160, '');
  const cleanPhoto = sanitizeString(photoURL, 500, '');
  try {
    await updateDoc(doc(db, 'players', uid), {
      displayName: cleanName,
      bio: cleanBio,
      photoURL: cleanPhoto,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function touchPlayerPresence(uid: string): Promise<void> {
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'players', uid), {
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Presence heartbeat is best-effort; ignore transient offline or permission errors.
  }
}

export function subscribeToPlayerProfile(
  uid: string,
  onData: (profile: PlayerProfile | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `players/${uid}`;
  return onSnapshot(
    doc(db, 'players', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as PlayerProfile) : null);
    },
    (error) => {
      console.warn(`[Firestore ${OperationType.GET} ${path}]`, error);
      onError?.(error);
    }
  );
}

export function subscribeToLeaderboard(
  onData: (players: PlayerProfile[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'players';
  const q = query(collection(db, 'players'), where('isPublic', '==', true), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as PlayerProfile)
        .sort((a, b) => {
          if (b.rating !== a.rating) return b.rating - a.rating;
          if (b.wins !== a.wins) return b.wins - a.wins;
          return a.displayName.localeCompare(b.displayName);
        });
      onData(list);
    },
    (error) => {
      console.warn(`[Firestore ${OperationType.LIST} ${path}]`, error);
      onError?.(error);
    }
  );
}

export function subscribeToOpenMatches(
  onData: (matches: OnlineMatchDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'matches';
  const q = query(
    collection(db, 'matches'),
    where('lobbyState', '==', 'open_public'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as OnlineMatchDoc)
        .filter((m) => m.status === 'waiting')
        .sort((a, b) => {
          const ta = (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          const tb = (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          return tb - ta;
        });
      onData(list);
    },
    (error) => {
      console.warn(`[Firestore ${OperationType.LIST} ${path}]`, error);
      onError?.(error);
    }
  );
}

export function subscribeToMyMatches(
  uid: string,
  onData: (matches: OnlineMatchDoc[]) => void
): Unsubscribe {
  const whiteMap = new Map<string, OnlineMatchDoc>();
  const blackMap = new Map<string, OnlineMatchDoc>();

  const emitMerged = () => {
    const merged = new Map<string, OnlineMatchDoc>();
    whiteMap.forEach((v, k) => merged.set(k, v));
    blackMap.forEach((v, k) => merged.set(k, v));
    const list = Array.from(merged.values()).sort((a, b) => {
      const ta = (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      const tb = (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      return tb - ta;
    });
    onData(list);
  };

  const qWhite = query(collection(db, 'matches'), where('whiteUid', '==', uid), limit(30));
  const qBlack = query(collection(db, 'matches'), where('blackUid', '==', uid), limit(30));

  const unsubW = onSnapshot(
    qWhite,
    (snap) => {
      whiteMap.clear();
      snap.docs.forEach((d) => whiteMap.set(d.id, d.data() as OnlineMatchDoc));
      emitMerged();
    },
    (error) => {
      console.warn(`[Firestore ${OperationType.LIST} matches(white)]`, error);
    }
  );

  const unsubB = onSnapshot(
    qBlack,
    (snap) => {
      blackMap.clear();
      snap.docs.forEach((d) => blackMap.set(d.id, d.data() as OnlineMatchDoc));
      emitMerged();
    },
    (error) => {
      console.warn(`[Firestore ${OperationType.LIST} matches(black)]`, error);
    }
  );

  return () => {
    unsubW();
    unsubB();
  };
}

export function subscribeToMatch(
  matchId: string,
  onData: (match: OnlineMatchDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `matches/${matchId}`;
  return onSnapshot(
    doc(db, 'matches', matchId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as OnlineMatchDoc) : null);
    },
    (error) => {
      console.warn(`[Firestore ${OperationType.GET} ${path}]`, error);
      onError?.(error);
    }
  );
}

export async function createOnlineMatch(params: {
  profile: PlayerProfile;
  preferredColor: 'w' | 'b' | 'random';
  timeControlId: string;
  isPublic: boolean;
}): Promise<OnlineMatchDoc> {
  const tc = TIME_CONTROLS.find((t) => t.id === params.timeControlId) ?? TIME_CONTROLS[4];
  const assignedColor: Color =
    params.preferredColor === 'random'
      ? Math.random() < 0.5
        ? 'w'
        : 'b'
      : params.preferredColor;

  const roomCode = generateRoomCode();
  const matchId = `room_${roomCode}`;
  const path = `matches/${matchId}`;

  const cleanName = sanitizeString(params.profile.displayName, 48, 'Chess Player');
  const safeRating = Math.max(400, Math.min(3500, Math.round(params.profile.rating)));

  const matchDoc: OnlineMatchDoc = {
    matchId,
    roomCode,
    isPublic: params.isPublic,
    lobbyState: params.isPublic ? 'open_public' : 'closed',
    status: 'waiting',
    timeControlId: tc.id,
    initialSeconds: tc.initialSeconds,
    incrementSeconds: tc.incrementSeconds,
    creatorUid: params.profile.uid,
    whiteUid: assignedColor === 'w' ? params.profile.uid : '',
    whiteName: assignedColor === 'w' ? cleanName : 'Waiting...',
    whiteRating: assignedColor === 'w' ? safeRating : 1200,
    blackUid: assignedColor === 'b' ? params.profile.uid : '',
    blackName: assignedColor === 'b' ? cleanName : 'Waiting...',
    blackRating: assignedColor === 'b' ? safeRating : 1200,
    fen: START_FEN,
    turn: 'w',
    moveCount: 0,
    lastMoveSan: '',
    lastMoveFrom: '',
    lastMoveTo: '',
    pgn: '',
    whiteClockSec: tc.initialSeconds,
    blackClockSec: tc.initialSeconds,
    drawOfferBy: '',
    winner: '',
    resultCode: '*',
    endReason: '',
    whiteEloDelta: 0,
    blackEloDelta: 0,
    whiteSettled: false,
    blackSettled: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'matches', matchId), matchDoc);
    return matchDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinOnlineMatch(
  rawCodeOrMatchId: string,
  profile: PlayerProfile
): Promise<{ match?: OnlineMatchDoc; error?: string }> {
  const normalized = rawCodeOrMatchId.trim().toUpperCase().replace(/^ROOM_/, '');
  if (!/^[A-Z0-9]{6}$/.test(normalized)) {
    return { error: 'Enter a valid 6-character room code.' };
  }
  const matchId = `room_${normalized}`;
  const path = `matches/${matchId}`;
  const ref = doc(db, 'matches', matchId);

  let existing: OnlineMatchDoc;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return { error: `No match found for code ${normalized}.` };
    }
    existing = snap.data() as OnlineMatchDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existing.whiteUid === profile.uid || existing.blackUid === profile.uid) {
    return { match: existing };
  }
  if (existing.status !== 'waiting') {
    return { error: 'This match is already underway or finished.' };
  }

  const cleanName = sanitizeString(profile.displayName, 48, 'Chess Player');
  const safeRating = Math.max(400, Math.min(3500, Math.round(profile.rating)));
  const joiningAsBlack = existing.blackUid === '';

  const patch = joiningAsBlack
    ? {
        blackUid: profile.uid,
        blackName: cleanName,
        blackRating: safeRating,
        status: 'active' as const,
        lobbyState: 'closed' as const,
        updatedAt: serverTimestamp(),
      }
    : {
        whiteUid: profile.uid,
        whiteName: cleanName,
        whiteRating: safeRating,
        status: 'active' as const,
        lobbyState: 'closed' as const,
        updatedAt: serverTimestamp(),
      };

  try {
    await updateDoc(ref, patch);
    return {
      match: {
        ...existing,
        ...patch,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function abortWaitingMatch(matchId: string): Promise<void> {
  const path = `matches/${matchId}`;
  try {
    await updateDoc(doc(db, 'matches', matchId), {
      status: 'aborted',
      lobbyState: 'closed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitOnlineMove(params: {
  match: OnlineMatchDoc;
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
  whiteClockSec: number;
  blackClockSec: number;
}): Promise<boolean> {
  const { match, from, to, promotion } = params;
  const chess = new Chess();
  if (match.pgn.trim()) {
    try {
      chess.loadPgn(match.pgn);
    } catch {
      try {
        chess.load(match.fen);
      } catch {
        return false;
      }
    }
  } else if (match.fen !== START_FEN) {
    try {
      chess.load(match.fen);
    } catch {
      return false;
    }
  }

  let applied = null;
  try {
    applied = chess.move({ from, to, promotion });
  } catch {
    return false;
  }
  if (!applied) return false;

  let nextWhiteClock = Math.max(0, Math.min(7200, Math.round(params.whiteClockSec * 10) / 10));
  let nextBlackClock = Math.max(0, Math.min(7200, Math.round(params.blackClockSec * 10) / 10));
  if (match.initialSeconds > 0 && match.incrementSeconds > 0) {
    if (applied.color === 'w') nextWhiteClock = Math.min(7200, nextWhiteClock + match.incrementSeconds);
    else nextBlackClock = Math.min(7200, nextBlackClock + match.incrementSeconds);
  }

  let status: 'active' | 'finished' = 'active';
  let winner: '' | 'w' | 'b' | 'draw' = '';
  let resultCode: '*' | '1-0' | '0-1' | '1/2-1/2' = '*';
  let endReason = '';
  let whiteEloDelta = 0;
  let blackEloDelta = 0;

  if (chess.isCheckmate()) {
    status = 'finished';
    winner = applied.color;
    resultCode = winner === 'w' ? '1-0' : '0-1';
    endReason = 'Checkmate';
  } else if (chess.isStalemate()) {
    status = 'finished';
    winner = 'draw';
    resultCode = '1/2-1/2';
    endReason = 'Stalemate';
  } else if (chess.isThreefoldRepetition()) {
    status = 'finished';
    winner = 'draw';
    resultCode = '1/2-1/2';
    endReason = 'Threefold Repetition';
  } else if (chess.isInsufficientMaterial()) {
    status = 'finished';
    winner = 'draw';
    resultCode = '1/2-1/2';
    endReason = 'Insufficient Material';
  } else if (chess.isDraw()) {
    status = 'finished';
    winner = 'draw';
    resultCode = '1/2-1/2';
    endReason = '50-Move Rule Draw';
  }

  if (status === 'finished' && winner !== '') {
    const deltas = calculateEloDeltas(match.whiteRating, match.blackRating, winner);
    whiteEloDelta = deltas.whiteDelta;
    blackEloDelta = deltas.blackDelta;
  }

  const rawPgn = chess
    .pgn({ maxWidth: 0, newline: ' ' })
    .replace(/\[[^\]]+\]\s*/g, '')
    .trim()
    .slice(0, 4000);

  const path = `matches/${match.matchId}`;
  try {
    await updateDoc(doc(db, 'matches', match.matchId), {
      fen: chess.fen().slice(0, 120),
      turn: chess.turn(),
      moveCount: match.moveCount + 1,
      lastMoveSan: applied.san.slice(0, 16),
      lastMoveFrom: applied.from,
      lastMoveTo: applied.to,
      pgn: rawPgn,
      whiteClockSec: nextWhiteClock,
      blackClockSec: nextBlackClock,
      drawOfferBy: '',
      status,
      winner,
      resultCode,
      endReason,
      whiteEloDelta,
      blackEloDelta,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDrawOffer(
  match: OnlineMatchDoc,
  drawOfferBy: '' | 'w' | 'b'
): Promise<void> {
  const path = `matches/${match.matchId}`;
  try {
    await updateDoc(doc(db, 'matches', match.matchId), {
      drawOfferBy,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function finishOnlineMatch(params: {
  match: OnlineMatchDoc;
  winner: 'w' | 'b' | 'draw';
  reason: string;
  whiteClockSec: number;
  blackClockSec: number;
}): Promise<void> {
  const { match, winner, reason } = params;
  const resultCode: '1-0' | '0-1' | '1/2-1/2' =
    winner === 'w' ? '1-0' : winner === 'b' ? '0-1' : '1/2-1/2';
  const deltas = calculateEloDeltas(match.whiteRating, match.blackRating, winner);
  const path = `matches/${match.matchId}`;

  try {
    await updateDoc(doc(db, 'matches', match.matchId), {
      status: 'finished',
      winner,
      resultCode,
      endReason: sanitizeString(reason, 64, 'Match Concluded'),
      drawOfferBy: '',
      whiteClockSec: Math.max(0, Math.min(7200, Math.round(params.whiteClockSec * 10) / 10)),
      blackClockSec: Math.max(0, Math.min(7200, Math.round(params.blackClockSec * 10) / 10)),
      whiteEloDelta: deltas.whiteDelta,
      blackEloDelta: deltas.blackDelta,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function settleFinishedMatchForPlayer(
  match: OnlineMatchDoc,
  profile: PlayerProfile
): Promise<boolean> {
  if (match.status !== 'finished' || match.winner === '') return false;

  const isWhite = match.whiteUid === profile.uid;
  const isBlack = match.blackUid === profile.uid;
  if (!isWhite && !isBlack) return false;
  if (isWhite && match.whiteSettled) return false;
  if (isBlack && match.blackSettled) return false;

  const myColor: Color = isWhite ? 'w' : 'b';
  const myDelta = isWhite ? match.whiteEloDelta : match.blackEloDelta;
  const won = match.winner === myColor;
  const drew = match.winner === 'draw';
  const lost = !won && !drew;

  const nextRating = Math.max(400, Math.min(3500, Math.round(profile.rating + myDelta)));
  const nextPeak = Math.max(profile.peakRating, nextRating);
  const nextWins = profile.wins + (won ? 1 : 0);
  const nextLosses = profile.losses + (lost ? 1 : 0);
  const nextDraws = profile.draws + (drew ? 1 : 0);
  const nextGames = nextWins + nextLosses + nextDraws;
  const nextStreak = won ? profile.winStreak + 1 : 0;
  const nextBestStreak = Math.max(profile.bestStreak, nextStreak);

  const batch = writeBatch(db);
  batch.update(doc(db, 'players', profile.uid), {
    rating: nextRating,
    peakRating: nextPeak,
    wins: nextWins,
    losses: nextLosses,
    draws: nextDraws,
    gamesPlayed: nextGames,
    winStreak: nextStreak,
    bestStreak: nextBestStreak,
    updatedAt: serverTimestamp(),
  });
  batch.update(
    doc(db, 'matches', match.matchId),
    isWhite
      ? { whiteSettled: true, updatedAt: serverTimestamp() }
      : { blackSettled: true, updatedAt: serverTimestamp() }
  );

  try {
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `matches/${match.matchId}`);
  }
}

function getTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    const fn = (ts as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn.call(ts);
  }
  return 0;
}

export function subscribeToMatchMessages(
  matchId: string,
  uid: string,
  onData: (messages: MatchChatMessage[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'matches', matchId, 'messages'),
    where('participantUids', 'array-contains', uid),
    limit(120)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as MatchChatMessage);
      list.sort((a, b) => {
        const diff = getTimestampMillis(a.createdAt) - getTimestampMillis(b.createdAt);
        if (diff !== 0) return diff;
        return a.messageId.localeCompare(b.messageId);
      });
      onData(list);
    },
    (err) => {
      console.warn(`[Firestore ${OperationType.LIST} matches/${matchId}/messages]`, err);
    }
  );
}

export async function sendMatchMessage(params: {
  match: OnlineMatchDoc;
  profile: PlayerProfile;
  text: string;
}): Promise<boolean> {
  const { match, profile, text } = params;
  const cleaned = sanitizeString(text, 300, '');
  if (!cleaned) return false;
  if (match.status !== 'active' && match.status !== 'finished') return false;
  if (!match.whiteUid || !match.blackUid || match.whiteUid === match.blackUid) return false;

  const senderColor: 'w' | 'b' | null =
    match.whiteUid === profile.uid ? 'w' : match.blackUid === profile.uid ? 'b' : null;
  if (!senderColor) return false;

  const msgRef = doc(collection(db, 'matches', match.matchId, 'messages'));
  const payload: MatchChatMessage = {
    messageId: msgRef.id,
    matchId: match.matchId,
    senderUid: profile.uid,
    senderName: sanitizeString(profile.displayName, 48, 'Chess Player'),
    senderColor,
    text: cleaned,
    participantUids: [match.whiteUid, match.blackUid],
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(msgRef, payload);
    return true;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `matches/${match.matchId}/messages/${msgRef.id}`
    );
  }
}

