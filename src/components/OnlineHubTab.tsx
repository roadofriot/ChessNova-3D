import { useEffect, useRef, useState } from 'react';
import {
  Globe,
  Trophy,
  User as UserIcon,
  LogIn,
  LogOut,
  Plus,
  Copy,
  Check,
  Swords,
  Wifi,
  WifiOff,
  Flame,
  Crown,
  XCircle,
  Play,
  Award,
  CalendarDays,
  Share2,
  Download,
  X,
  MessageSquare,
  Send,
  Mail,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Zap,
  Users,
  ChevronDown,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  TIME_CONTROLS,
  type MatchChatMessage,
  type OnlineMatchDoc,
  type PlayerProfile,
} from '../types/chess';
import { getRankTier } from '../firebase/multiplayerService';
import { formatAuthError } from '../firebase/client';
import type { LocalMatchSummary, LocalPlayerIdentity } from '../platform/localProfile';
import { soundEngine } from '../audio/soundEngine';
import { computePuzzleStreakSummary } from '../utils/puzzleStreak';
import { generateProfileShareCard, triggerImageDownload } from '../utils/profileShareCard';

export type OnlineSubView = 'play' | 'rankings' | 'profile';

interface OnlineHubTabProps {
  authUser: User | null;
  authLoading: boolean;
  isOnlineNetwork: boolean;
  playerProfile: PlayerProfile | null;
  localIdentity: LocalPlayerIdentity;
  localSummary: LocalMatchSummary;
  leaderboard: PlayerProfile[];
  openMatches: OnlineMatchDoc[];
  myMatches: OnlineMatchDoc[];
  activeOnlineMatch: OnlineMatchDoc | null;
  subView?: OnlineSubView;
  onSubViewChange?: (view: OnlineSubView) => void;
  onSignInGoogle: () => Promise<void>;
  onSignInEmail: (email: string, password: string) => Promise<void>;
  onSignUpEmail: (email: string, password: string, displayName: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<boolean>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onUpdateProfile: (displayName: string, bio: string) => Promise<void>;
  onCreateOnlineMatch: (opts: {
    preferredColor: 'w' | 'b' | 'random';
    timeControlId: string;
    isPublic: boolean;
  }) => Promise<void>;
  onJoinOnlineMatch: (codeOrId: string) => Promise<string | null>;
  onQuickMatch?: (timeControlId: string) => Promise<{ action: 'joined' | 'created'; match?: OnlineMatchDoc; error?: string }>;
  onOpenExistingMatch: (match: OnlineMatchDoc) => void;
  onAbortWaitingMatch: (matchId: string) => Promise<void>;
  onReplayOnlineMatch: (match: OnlineMatchDoc) => void;
  onStartOfflineSetup?: () => void;
  // Real-time Ranked Match Chat
  matchMessages: MatchChatMessage[];
  onSendMatchMessage: (text: string) => Promise<void>;
  // Consecutive-day Puzzle Streak summary for Player Profile
  puzzleSolvedDates: string[];
  dailyDateKey: string;
  puzzleRating: number;
  solvedPuzzlesCount: number;
  onStartDailyPuzzle: () => void;
}

const QUICK_CHAT_PHRASES = ['GLHF!', 'Nice move!', 'Well played', 'GG!'] as const;

function formatChatTime(ts: unknown): string {
  if (!ts || typeof ts !== 'object') return 'now';
  const maybe = ts as { toDate?: () => Date };
  if (typeof maybe.toDate !== 'function') return 'now';
  const d = maybe.toDate();
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function OnlineHubTab({
  authUser,
  authLoading,
  isOnlineNetwork,
  playerProfile,
  localIdentity,
  localSummary,
  leaderboard,
  openMatches,
  myMatches,
  activeOnlineMatch,
  subView: controlledSubView,
  onSubViewChange,
  onSignInGoogle,
  onSignInEmail,
  onSignUpEmail,
  onResendVerification,
  onRefreshVerification,
  onSendPasswordReset,
  onSignOut,
  onUpdateProfile,
  onCreateOnlineMatch,
  onJoinOnlineMatch,
  onQuickMatch,
  onOpenExistingMatch,
  onAbortWaitingMatch,
  onReplayOnlineMatch,
  onStartOfflineSetup,
  matchMessages,
  onSendMatchMessage,
  puzzleSolvedDates,
  dailyDateKey,
  puzzleRating,
  solvedPuzzlesCount,
  onStartDailyPuzzle,
}: OnlineHubTabProps) {
  const [internalSubView, setInternalSubView] = useState<OnlineSubView>('play');
  const subView = controlledSubView ?? internalSubView;
  const setSubView = (next: OnlineSubView) => {
    setInternalSubView(next);
    onSubViewChange?.(next);
  };
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackInfo, setFeedbackInfo] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Authentication form state (Google Gmail primary + collapsible Email/Password fallback)
  const [showEmailForm, setShowEmailForm] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authEmail, setAuthEmail] = useState<string>('');
  const [authPassword, setAuthPassword] = useState<string>('');
  const [authDisplayName, setAuthDisplayName] = useState<string>(localIdentity.displayName);

  // Create room form state
  const [preferredColor, setPreferredColor] = useState<'w' | 'b' | 'random'>('random');
  const [timeControlId, setTimeControlId] = useState<string>('5+0');
  const [isPublicRoom, setIsPublicRoom] = useState<boolean>(true);
  const [joinCode, setJoinCode] = useState<string>('');

  // Match Chat state
  const [chatDraft, setChatDraft] = useState<string>('');
  const [sendingChat, setSendingChat] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // Profile editor state
  const [editingProfile, setEditingProfile] = useState<boolean>(false);
  const [draftName, setDraftName] = useState<string>(
    playerProfile?.displayName ?? localIdentity.displayName
  );
  const [draftBio, setDraftBio] = useState<string>(
    playerProfile?.bio ?? localIdentity.bio
  );

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [matchMessages.length, activeOnlineMatch?.matchId]);

  const handleSendChat = async (rawText?: string) => {
    const textToSend = (rawText ?? chatDraft).trim();
    if (!textToSend || sendingChat) return;
    setSendingChat(true);
    setChatError(null);
    try {
      soundEngine.playUiClick();
      await onSendMatchMessage(textToSend);
      if (rawText === undefined) {
        setChatDraft('');
      }
    } catch {
      setChatError('Could not deliver message. Check connection and try again.');
    } finally {
      setSendingChat(false);
    }
  };

  // Shareable profile summary card image state
  const [shareCard, setShareCard] = useState<{ dataUrl: string; filename: string } | null>(null);
  const [shareDownloaded, setShareDownloaded] = useState<boolean>(false);

  const handleCopyCode = async (code: string) => {
    soundEngine.playUiClick();
    try {
      await navigator.clipboard?.writeText(code);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = code;
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleSignIn = async () => {
    soundEngine.playUiClick();
    setFeedbackError(null);
    setFeedbackInfo(null);
    setBusyAction('signin');
    try {
      await onSignInGoogle();
    } catch (err) {
      setFeedbackError(formatAuthError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleEmailAuthSubmit = async () => {
    const emailTrim = authEmail.trim();
    if (!emailTrim || !authPassword) {
      setFeedbackError('Enter your email and password.');
      return;
    }
    soundEngine.playUiClick();
    setFeedbackError(null);
    setFeedbackInfo(null);
    setBusyAction('email');
    try {
      if (authMode === 'signup') {
        await onSignUpEmail(emailTrim, authPassword, authDisplayName.trim() || localIdentity.displayName);
        setFeedbackInfo(
          'Account created! Check your inbox for a verification email to activate online ranked matches.'
        );
      } else {
        await onSignInEmail(emailTrim, authPassword);
        setAuthPassword('');
      }
    } catch (err) {
      setFeedbackError(formatAuthError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleForgotPassword = async () => {
    const emailTrim = authEmail.trim();
    if (!emailTrim) {
      setFeedbackError('Enter your email address first to reset your password.');
      return;
    }
    soundEngine.playUiClick();
    setFeedbackError(null);
    setFeedbackInfo(null);
    setBusyAction('reset');
    try {
      await onSendPasswordReset(emailTrim);
      setFeedbackInfo(`Password reset link sent to ${emailTrim}.`);
    } catch (err) {
      setFeedbackError(formatAuthError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleResendVerificationEmail = async () => {
    soundEngine.playUiClick();
    setFeedbackError(null);
    setFeedbackInfo(null);
    setBusyAction('resend');
    try {
      await onResendVerification();
      setFeedbackInfo('Verification email sent! Open the link in your inbox, then tap Refresh Status.');
    } catch (err) {
      setFeedbackError(formatAuthError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshVerificationStatus = async () => {
    soundEngine.playUiClick();
    setFeedbackError(null);
    setFeedbackInfo(null);
    setBusyAction('refresh');
    try {
      const verified = await onRefreshVerification();
      if (verified) {
        setFeedbackInfo('Email verified! Ranked Multiplayer and Global Profile are now active.');
      } else {
        setFeedbackError('Email is still unverified. Open the link in your email inbox first.');
      }
    } catch (err) {
      setFeedbackError(formatAuthError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreate = async () => {
    soundEngine.playUiClick();
    setFeedbackError(null);
    setBusyAction('create');
    try {
      await onCreateOnlineMatch({
        preferredColor,
        timeControlId,
        isPublic: isPublicRoom,
      });
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Could not create match.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinByCode = async (code: string) => {
    soundEngine.playUiClick();
    setFeedbackError(null);
    setBusyAction('join');
    try {
      const err = await onJoinOnlineMatch(code);
      if (err) setFeedbackError(err);
      else setJoinCode('');
    } catch (e) {
      setFeedbackError(e instanceof Error ? e.message : 'Could not join match.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickConnect = async () => {
    if (!onQuickMatch) return;
    soundEngine.playUiClick();
    setFeedbackError(null);
    setFeedbackInfo(null);
    setBusyAction('quickmatch');
    try {
      const res = await onQuickMatch(timeControlId);
      if (res.error) {
        setFeedbackError(res.error);
      } else if (res.action === 'joined') {
        setFeedbackInfo('Matched with a live opponent! Your game is ready on the board.');
      } else {
        setFeedbackInfo(
          `No open opponent right now — created live public room ${res.match?.roomCode ?? ''} so others can connect instantly.`
        );
      }
    } catch (e) {
      setFeedbackError(e instanceof Error ? e.message : 'Quick connect failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveProfile = async () => {
    if (!draftName.trim()) return;
    soundEngine.playUiClick();
    setBusyAction('profile');
    setFeedbackError(null);
    setFeedbackInfo(null);
    try {
      await onUpdateProfile(draftName.trim(), draftBio.trim());
      setEditingProfile(false);
      setFeedbackInfo(
        canPlayRanked
          ? 'Profile updated and synced to your cloud account.'
          : 'Local player profile saved.'
      );
    } catch (e) {
      setFeedbackError(e instanceof Error ? e.message : 'Could not update profile.');
    } finally {
      setBusyAction(null);
    }
  };

  const isVerifiedAccount = Boolean(authUser && authUser.emailVerified);
  const canPlayRanked = Boolean(isVerifiedAccount && playerProfile);
  const activeDisplayName = playerProfile?.displayName || authUser?.displayName || localIdentity.displayName;
  const activeBio = playerProfile?.bio || localIdentity.bio;
  const activeRating = playerProfile?.rating ?? localSummary.estimatedRating;
  const activePeakRating = playerProfile?.peakRating ?? Math.max(activeRating, localSummary.estimatedRating);
  const effectiveWins = playerProfile?.wins ?? localSummary.wins;
  const effectiveDraws = playerProfile?.draws ?? localSummary.draws;
  const effectiveLosses = playerProfile?.losses ?? localSummary.losses;
  const totalGames = playerProfile?.gamesPlayed ?? localSummary.gamesPlayed;
  const winPct = totalGames > 0 ? Math.round((effectiveWins / totalGames) * 100) : 0;
  const drawPct = totalGames > 0 ? Math.round((effectiveDraws / totalGames) * 100) : 0;
  const lossPct = totalGames > 0 ? Math.max(0, 100 - winPct - drawPct) : 0;

  const myRankPosition = playerProfile
    ? leaderboard.findIndex((p) => p.uid === playerProfile.uid) + 1
    : 0;

  const ongoingMyMatches = myMatches.filter(
    (m) => m.status === 'active' || m.status === 'waiting'
  );
  const finishedMyMatches = myMatches.filter((m) => m.status === 'finished');
  const streakSummary = computePuzzleStreakSummary(puzzleSolvedDates, dailyDateKey);

  // Active players seen within the last 5 minutes (plus live open lobby hosts)
  const nowMs = Date.now();
  const activeOnlinePlayers = leaderboard.filter((p) => {
    if (p.uid === authUser?.uid) return false;
    const updatedMs =
      (p.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
    const isRecent = updatedMs > 0 && nowMs - updatedMs <= 5 * 60 * 1000;
    const isHostingOpen = openMatches.some((m) => m.creatorUid === p.uid);
    return isRecent || isHostingOpen;
  });
  const joinableOpenMatches = openMatches.filter((m) => m.creatorUid !== authUser?.uid);

  const handleGenerateShareCard = () => {
    soundEngine.playUiClick();
    const peakOnline = playerProfile ? Math.max(playerProfile.peakRating, playerProfile.rating) : 0;
    const highestRating = Math.max(peakOnline, puzzleRating, localSummary.estimatedRating);
    const highestRatingSource =
      playerProfile && peakOnline >= puzzleRating
        ? 'Peak Online Elo Rating'
        : puzzleSolvedDates.length > 0 && puzzleRating >= localSummary.estimatedRating
          ? 'Highest Tactical Puzzle Rating'
          : 'Estimated Local Studio Rating';
    const rankLabel = playerProfile
      ? getRankTier(highestRating).label
      : streakSummary.currentTier?.title ?? getRankTier(highestRating).label;

    const generated = generateProfileShareCard({
      displayName: activeDisplayName,
      rankLabel,
      highestRating,
      highestRatingSource,
      onlineRating: playerProfile ? playerProfile.rating : localSummary.estimatedRating,
      puzzleRating,
      wins: effectiveWins,
      draws: effectiveDraws,
      losses: effectiveLosses,
      solvedPuzzlesCount,
      dateKey: dailyDateKey,
      streak: streakSummary,
    });
    setShareCard(generated);
    setShareDownloaded(false);
  };

  const handleDownloadShareCard = () => {
    if (!shareCard) return;
    soundEngine.playUiClick();
    triggerImageDownload(shareCard.dataUrl, shareCard.filename);
    setShareDownloaded(true);
    window.setTimeout(() => setShareDownloaded(false), 2200);
  };

  const renderShareCardPreview = () => {
    if (!shareCard) return null;
    return (
      <section
        aria-label="Shareable Player Summary Card Preview"
        className="hud-reveal-down p-3 rounded-lg bg-[#12151E] border border-[#D4A359]/45 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#F4F1EA]">
            Profile Summary Card Ready
          </div>
          <button
            type="button"
            onClick={() => setShareCard(null)}
            aria-label="Close share card preview"
            className="p-1 rounded text-[#9C9990] hover:text-[#F4F1EA] hover:bg-white/8 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="rounded-md overflow-hidden border border-white/10 bg-[#0C0E14]">
          <img
            src={shareCard.dataUrl}
            alt="Generated player profile summary card showing puzzle streak and highest rating"
            className="w-full h-auto block"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadShareCard}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] text-xs font-semibold transition-colors cursor-pointer"
          >
            {shareDownloaded ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Saved PNG</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Download Image (PNG)</span>
              </>
            )}
          </button>
        </div>
      </section>
    );
  };

  const renderPuzzleStreakCard = (showShareTrigger = false) => (
    <section
      aria-label="Puzzle Streak Summary"
      className="p-3.5 rounded-lg bg-[#151822] border border-[#D4A359]/25 space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#D4A359]/14 border border-[#D4A359]/35 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4 text-[#D4A359]" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-semibold text-[#F4F1EA]">Puzzle Streak</h4>
            <p className="text-[11px] text-[#9C9990] leading-snug">
              {streakSummary.solvedToday
                ? 'Daily tactical goal complete'
                : streakSummary.currentDays > 0
                  ? 'Solve a puzzle today to extend your streak'
                  : 'Solve a tactical puzzle to begin a daily streak'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#101219] border border-white/10 text-[10px] font-medium text-[#E8C884]">
            <Award className="w-3 h-3 text-[#D4A359]" />
            <span>{streakSummary.currentTier ? streakSummary.currentTier.title : 'Initiate'}</span>
          </span>
          {showShareTrigger && (
            <button
              type="button"
              onClick={handleGenerateShareCard}
              title="Generate shareable summary card image"
              aria-label="Share profile summary card"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#D4A359]/16 hover:bg-[#D4A359]/28 border border-[#D4A359]/45 text-[10px] font-semibold text-[#E8C884] transition-colors cursor-pointer"
            >
              <Share2 className="w-3 h-3" />
              <span>Share</span>
            </button>
          )}
        </div>
      </div>

      {/* Consecutive Days Counter + Key Metrics */}
      <div className="flex items-end justify-between gap-3 pt-0.5">
        <div className="flex items-baseline gap-1.5">
          <span className="text-2xl font-mono-tabular font-bold text-[#F4F1EA] leading-none">
            {streakSummary.currentDays}
          </span>
          <span className="text-xs text-[#B8B4A9]">
            {streakSummary.currentDays === 1 ? 'consecutive day' : 'consecutive days'}
          </span>
        </div>
        <div className="text-right font-mono-tabular text-[11px] text-[#9C9990]">
          <span>Best {streakSummary.bestDays}d</span>
          <span className="mx-1.5 opacity-40">·</span>
          <span className="text-[#D4A359]">{puzzleRating} Tact</span>
        </div>
      </div>

      {/* Visual Progress Bar to Next Achievement Level */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#D6D2C9] font-medium">
            {streakSummary.nextTier
              ? `Next: ${streakSummary.nextTier.title}`
              : 'All Streak Achievements Unlocked'}
          </span>
          <span className="font-mono-tabular text-[#D4A359]">
            {streakSummary.nextTier
              ? `${streakSummary.currentDays} / ${streakSummary.nextTier.daysRequired}d`
              : `${streakSummary.currentDays}d`}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Progress to next puzzle streak achievement level"
          aria-valuenow={streakSummary.progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 rounded-full bg-[#242836] overflow-hidden"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#C08B3E] via-[#D4A359] to-[#F3D28B] transition-all duration-300"
            style={{ width: `${streakSummary.progressPct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] text-[#9C9990]">
          <span>
            {streakSummary.nextTier
              ? `${streakSummary.daysToNextTier} ${
                  streakSummary.daysToNextTier === 1 ? 'day' : 'days'
                } to unlock ${streakSummary.nextTier.title}`
              : 'Maximum achievement tier reached'}
          </span>
          <span className="font-mono-tabular">{streakSummary.progressPct}%</span>
        </div>
      </div>

      {/* 7-Day Activity Strip */}
      <div className="pt-2 border-t border-white/8 space-y-1.5">
        <div className="flex items-center justify-between text-[10px] text-[#9C9990]">
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="w-3 h-3 text-[#D4A359]" />
            <span>Last 7 Days</span>
          </span>
          <span className="font-mono-tabular">{solvedPuzzlesCount} tactics solved</span>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {streakSummary.recent7Days.map((d) => (
            <div
              key={d.dateKey}
              title={`${d.dateKey}${d.solved ? ' · Solved' : ''}`}
              className={`flex flex-col items-center py-1 rounded border text-[10px] ${
                d.solved
                  ? 'bg-[#D4A359]/18 border-[#D4A359]/50 text-[#F4F1EA]'
                  : d.isToday
                    ? 'bg-[#101219] border-white/20 text-[#B8B4A9]'
                    : 'bg-[#101219]/60 border-white/6 text-[#7D7A72]'
              }`}
            >
              <span className="leading-none">{d.shortLabel.slice(0, 2)}</span>
              <span className="mt-1 flex items-center justify-center h-3">
                {d.solved ? (
                  <Check className="w-3 h-3 text-[#D4A359]" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-white/15" />
                )}
              </span>
            </div>
          ))}
        </div>
      </div>

      {!streakSummary.solvedToday && (
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onStartDailyPuzzle();
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md bg-[#D4A359]/16 hover:bg-[#D4A359]/26 border border-[#D4A359]/45 text-[#E8C884] text-xs font-semibold transition-colors cursor-pointer"
        >
          <Play className="w-3 h-3" />
          <span>Solve Today&apos;s Puzzle</span>
        </button>
      )}
    </section>
  );

  const renderAuthCard = () => {
    if (authUser && !authUser.emailVerified) {
      return (
        <section className="p-4 rounded-xl bg-[#151822] border border-amber-400/40 space-y-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-xs font-semibold text-[#F4F1EA]">
                Verify Your Email to Activate Online Ranked
              </h4>
              <p className="text-[11px] text-[#9C9990] leading-relaxed">
                Signed in as <span className="text-[#E6E2D8] font-medium">{authUser.email}</span>.
                Open the verification link sent to your inbox, then tap Refresh Status below.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyAction !== null || !isOnlineNetwork}
              onClick={handleRefreshVerificationStatus}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#D4A359] hover:bg-[#E2B56E] disabled:opacity-45 text-[#111216] text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{busyAction === 'refresh' ? 'Checking...' : 'Refresh Status'}</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null || !isOnlineNetwork}
              onClick={handleResendVerificationEmail}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#1D2230] hover:bg-[#272D3F] border border-white/12 text-xs text-[#E6E2D8] cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5 text-[#D4A359]" />
              <span>{busyAction === 'resend' ? 'Sending...' : 'Resend Link'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              void onSignOut();
            }}
            className="w-full py-1.5 rounded-md bg-white/6 hover:bg-white/10 text-[11px] text-[#B8B4A9] cursor-pointer"
          >
            Sign Out / Switch Account
          </button>
        </section>
      );
    }

    if (authUser) return null;

    return (
      <section className="p-4 rounded-xl bg-[#151822] border border-[#D4A359]/40 space-y-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#D4A359]/18 border border-[#D4A359]/45 flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4 text-[#D4A359]" />
          </div>
          <div className="space-y-0.5">
            <h3 className="text-xs font-semibold text-[#F4F1EA]">
              Sign In with Gmail &amp; Cloud Sync
            </h3>
            <p className="text-[11px] text-[#9C9990] leading-relaxed">
              One-tap Google (Gmail) login instantly verifies your account for live online
              multiplayer, global Elo ratings, and cross-device sync.
            </p>
          </div>
        </div>

        {/* Primary CTA: Google / Gmail Login */}
        <button
          type="button"
          disabled={authLoading || busyAction !== null || !isOnlineNetwork}
          onClick={handleSignIn}
          className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg bg-[#D4A359] hover:bg-[#E2B56E] disabled:opacity-45 text-[#111216] text-xs font-semibold transition-colors cursor-pointer shadow-sm"
        >
          <span className="w-4 h-4 rounded-full bg-[#111216] text-[#F4F1EA] font-bold text-[10px] flex items-center justify-center shrink-0">
            G
          </span>
          <span>
            {authLoading || busyAction === 'signin'
              ? 'Connecting Google Account...'
              : 'Continue with Google (Gmail)'}
          </span>
        </button>

        {/* Secondary Collapsible Email & Password Auth */}
        <div className="pt-1 border-t border-white/8">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowEmailForm((v) => !v);
            }}
            className="w-full flex items-center justify-between py-1 text-[11px] text-[#B8B4A9] hover:text-[#F4F1EA] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#D4A359]" />
              <span>Or use Email &amp; Password</span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${showEmailForm ? 'rotate-180' : ''}`}
            />
          </button>

          {showEmailForm && (
            <div className="mt-2.5 space-y-2.5">
              <div className="grid grid-cols-2 gap-1 bg-[#101219] p-1 rounded-lg border border-white/8">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signin');
                    setFeedbackError(null);
                    setFeedbackInfo(null);
                  }}
                  className={`py-1.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                    authMode === 'signin'
                      ? 'bg-[#D4A359]/25 text-[#F4F1EA] border border-[#D4A359]/50'
                      : 'text-[#B8B4A9] hover:text-[#F4F1EA]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setFeedbackError(null);
                    setFeedbackInfo(null);
                  }}
                  className={`py-1.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                    authMode === 'signup'
                      ? 'bg-[#D4A359]/25 text-[#F4F1EA] border border-[#D4A359]/50'
                      : 'text-[#B8B4A9] hover:text-[#F4F1EA]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleEmailAuthSubmit();
                }}
                className="space-y-2"
              >
                {authMode === 'signup' && (
                  <input
                    type="text"
                    value={authDisplayName}
                    onChange={(e) => setAuthDisplayName(e.target.value)}
                    placeholder="Display Name (e.g. GrandmasterSam)"
                    maxLength={48}
                    className="w-full rounded-md bg-[#101219] border border-white/12 px-2.5 py-2 text-xs text-[#F4F1EA] placeholder:text-[#6E6C66] focus:outline-none focus:border-[#D4A359]"
                  />
                )}
                <input
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Email address"
                  autoComplete="email"
                  className="w-full rounded-md bg-[#101219] border border-white/12 px-2.5 py-2 text-xs text-[#F4F1EA] placeholder:text-[#6E6C66] focus:outline-none focus:border-[#D4A359]"
                />
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder={authMode === 'signup' ? 'Password (min 6 characters)' : 'Password'}
                  autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                  className="w-full rounded-md bg-[#101219] border border-white/12 px-2.5 py-2 text-xs text-[#F4F1EA] placeholder:text-[#6E6C66] focus:outline-none focus:border-[#D4A359]"
                />

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  {authMode === 'signin' ? (
                    <button
                      type="button"
                      disabled={busyAction !== null || !isOnlineNetwork}
                      onClick={() => void handleForgotPassword()}
                      className="text-[11px] text-[#D4A359] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  ) : (
                    <span className="text-[10px] text-[#9C9990]">
                      Verification link sent on sign up
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={authLoading || busyAction !== null || !isOnlineNetwork}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1E2230] hover:bg-[#272D3F] border border-white/15 disabled:opacity-45 text-[#F4F1EA] text-xs font-semibold cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5 text-[#D4A359]" />
                    <span>
                      {busyAction === 'email'
                        ? 'Please wait...'
                        : authMode === 'signup'
                          ? 'Register'
                          : 'Sign In'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-4">
      {/* Connection & Mode Summary */}
      <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#141720] border border-white/8 text-[11px]">
        <div className="flex items-center gap-2">
          {isOnlineNetwork ? (
            <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          )}
          <span className="text-[#E6E2D8] font-medium">
            {isOnlineNetwork
              ? canPlayRanked
                ? 'Online · Ranked Multiplayer Active'
                : authUser
                  ? 'Signed In · Verify Email for Ranked'
                  : 'Online Ready · Sign In or Play Offline'
              : 'Offline Mode · Local Profile, AI, 2P & Puzzles Ready'}
          </span>
        </div>
      </div>

      {/* Unified Player Identity Banner (Always visible Offline or Online) */}
      <div className="p-3 rounded-lg bg-[#151822] border border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {playerProfile?.photoURL ? (
            <img
              src={playerProfile.photoURL}
              alt={activeDisplayName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full border border-[#D4A359]/50 object-cover shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#242836] border border-[#D4A359]/40 flex items-center justify-center text-xs font-semibold text-[#D4A359] shrink-0">
              {activeDisplayName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[#F4F1EA] truncate">
                {activeDisplayName}
              </span>
              {canPlayRanked && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-[9px] font-semibold text-emerald-300 border border-emerald-400/30">
                  Cloud
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono-tabular text-[#9C9990] flex items-center gap-1.5">
              <span className={getRankTier(activeRating).colorClass}>
                {getRankTier(activeRating).label}
              </span>
              <span>·</span>
              <span className="text-[#D4A359] font-semibold">
                {activeRating} {playerProfile ? 'Elo' : 'Est.'}
              </span>
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[11px] font-mono-tabular text-[#E6E2D8]">
            {effectiveWins}W-{effectiveLosses}L-{effectiveDraws}D
          </div>
          <div className="text-[10px] font-mono-tabular text-[#9C9990]">
            {myRankPosition > 0
              ? `Rank #${myRankPosition}`
              : playerProfile
                ? 'Unranked'
                : 'Local Profile'}
          </div>
        </div>
      </div>

      {/* Sub-Navigation (Always available: Multiplayer | Profile | Rankings) */}
      <div className="grid grid-cols-3 gap-1 bg-[#171A24] p-1 rounded-lg">
        {(
          [
            { id: 'play', label: 'Multiplayer', icon: Swords },
            { id: 'profile', label: 'Profile', icon: UserIcon },
            { id: 'rankings', label: 'Rankings', icon: Trophy },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setSubView(tab.id);
                setFeedbackError(null);
                setFeedbackInfo(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#D4A359] text-[#111216] font-semibold'
                  : 'text-[#B8B4A9] hover:text-[#F4F1EA]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {feedbackError && (
        <div className="px-3 py-2 rounded-lg bg-red-500/12 border border-red-400/35 text-xs text-red-300">
          {feedbackError}
        </div>
      )}

      {feedbackInfo && (
        <div className="px-3 py-2 rounded-lg bg-emerald-500/12 border border-emerald-400/35 text-xs text-emerald-300">
          {feedbackInfo}
        </div>
      )}

      {/* SUB-VIEW 1: LIVE MULTIPLAYER LOBBY & ROOMS */}
      {subView === 'play' && !canPlayRanked && (
        <div className="space-y-4">
          {renderAuthCard()}

          <section className="p-3.5 rounded-lg bg-[#151822] border border-white/10 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F4F1EA]">
              <Globe className="w-3.5 h-3.5 text-[#D4A359]" />
              <span>How Online Play Works</span>
            </div>
            <ol className="text-[11px] text-[#9C9990] space-y-1 list-decimal list-inside leading-relaxed">
              <li>Create or sign in with your verified ChessNova email (or Google on Web).</li>
              <li>Tap Create Live Match for a public challenge or private 6-letter Room Code.</li>
              <li>Share the Room Code with a friend to play live 3D chess with synced clocks and chat.</li>
            </ol>
            {onStartOfflineSetup && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onStartOfflineSetup();
                }}
                className="w-full mt-2 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#1E2230] hover:bg-[#272C3D] border border-white/10 text-xs font-medium text-[#E8C884] cursor-pointer"
              >
                <Swords className="w-3.5 h-3.5 text-[#D4A359]" />
                <span>Play 2P Local / Fast Bot Offline</span>
              </button>
            )}
          </section>
        </div>
      )}

      {subView === 'play' && canPlayRanked && (
        <div className="space-y-4">
              {/* Players Online Now & 1-Click Quick Connect Matchmaking */}
              <section className="p-3.5 rounded-lg bg-[#151822] border border-emerald-400/25 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-65" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
                    </span>
                    <h4 className="text-xs font-semibold text-[#F4F1EA] truncate">
                      Players Online Now
                    </h4>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-emerald-300 shrink-0">
                    {activeOnlinePlayers.length + 1} active · {joinableOpenMatches.length} open
                  </span>
                </div>

                {activeOnlinePlayers.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {activeOnlinePlayers.slice(0, 6).map((p) => {
                      const openChallenge = joinableOpenMatches.find((m) => m.creatorUid === p.uid);
                      return (
                        <div
                          key={p.uid}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#101219] border border-white/10 text-[11px]"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                          <span className="text-[#E6E2D8] font-medium max-w-[96px] truncate">
                            {p.displayName}
                          </span>
                          <span className="font-mono-tabular text-[#D4A359] text-[10px]">
                            {p.rating}
                          </span>
                          {openChallenge && (
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => handleJoinByCode(openChallenge.roomCode)}
                              className="ml-0.5 px-1.5 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 text-[10px] font-semibold cursor-pointer"
                            >
                              Play
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-[11px] text-[#9C9990]">
                    <Users className="w-3.5 h-3.5 text-[#D4A359] shrink-0" />
                    <span>
                      You&apos;re online in the lobby. Tap Quick Connect to pair with the next live
                      player or open a public challenge.
                    </span>
                  </div>
                )}

                {onQuickMatch && (
                  <button
                    type="button"
                    disabled={busyAction !== null || !playerProfile || !isOnlineNetwork}
                    onClick={handleQuickConnect}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 disabled:opacity-45 text-emerald-200 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 text-emerald-300" />
                    <span>
                      {busyAction === 'quickmatch'
                        ? 'Finding Live Opponent...'
                        : joinableOpenMatches.length > 0
                          ? `Quick Connect (${joinableOpenMatches.length} Live Opponent Ready)`
                          : `Quick Connect · Open ${timeControlId} Match`}
                    </span>
                  </button>
                )}
              </section>

              {/* Waiting Room Invite Card if user is currently waiting */}
              {activeOnlineMatch && activeOnlineMatch.status === 'waiting' && (
                <section className="p-3.5 rounded-lg bg-[#191D29] border border-[#D4A359]/50 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#D4A359]">
                      Waiting for Opponent...
                    </span>
                    <span className="text-[11px] font-mono-tabular text-[#9C9990]">
                      {activeOnlineMatch.timeControlId}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-[#101219] px-3 py-2 rounded-md border border-white/10">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[#9C9990]">
                        Room Code
                      </div>
                      <div className="text-base font-mono-tabular font-bold tracking-widest text-[#F4F1EA]">
                        {activeOnlineMatch.roomCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(activeOnlineMatch.roomCode)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] text-xs font-semibold cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAbortWaitingMatch(activeOnlineMatch.matchId)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-white/6 hover:bg-red-500/20 text-xs text-[#C8C4BA] hover:text-red-300 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Cancel Waiting Room</span>
                  </button>
                </section>
              )}

              {/* Real-Time Ranked Match Chat (Active or Finished Ranked Match) */}
              {activeOnlineMatch &&
                (activeOnlineMatch.status === 'active' ||
                  activeOnlineMatch.status === 'finished') && (
                  <section className="p-3.5 rounded-lg bg-[#151822] border border-[#D4A359]/35 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <MessageSquare className="w-3.5 h-3.5 text-[#D4A359] shrink-0" />
                        <h4 className="text-xs font-semibold text-[#F4F1EA] truncate">
                          Match Chat
                        </h4>
                        <span className="text-[10px] text-[#9C9990] truncate">
                          · vs{' '}
                          {authUser?.uid === activeOnlineMatch.whiteUid
                            ? activeOnlineMatch.blackName
                            : activeOnlineMatch.whiteName}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 ${
                          activeOnlineMatch.status === 'active'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                            : 'bg-white/6 text-[#9C9990] border border-white/10'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            activeOnlineMatch.status === 'active'
                              ? 'bg-emerald-400'
                              : 'bg-[#9C9990]'
                          }`}
                        />
                        {activeOnlineMatch.status === 'active' ? 'Live' : 'Post-Game'}
                      </span>
                    </div>

                    {/* Message Stream */}
                    <div
                      ref={chatScrollRef}
                      className="h-44 overflow-y-auto chess-scroll rounded-md bg-[#0E1017] border border-white/8 p-2.5 space-y-2"
                    >
                      {matchMessages.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center px-3">
                          <p className="text-[11px] text-[#9C9990]">
                            Private real-time chat with your opponent.
                          </p>
                          <p className="text-[10px] text-[#6E6C66] mt-0.5">
                            Say hello or tap a quick message below.
                          </p>
                        </div>
                      ) : (
                        matchMessages.map((msg) => {
                          const isMine = msg.senderUid === authUser?.uid;
                          return (
                            <div
                              key={msg.messageId}
                              className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                            >
                              <div className="flex items-center gap-1.5 mb-0.5 px-0.5">
                                <span
                                  className={`w-2 h-2 rounded-[2px] border ${
                                    msg.senderColor === 'w'
                                      ? 'bg-[#F4EFE3] border-white/40'
                                      : 'bg-[#1F222B] border-[#D4A359]/70'
                                  }`}
                                />
                                <span className="text-[10px] font-medium text-[#B8B4A9]">
                                  {isMine ? 'You' : msg.senderName}
                                </span>
                                <span className="text-[9px] font-mono-tabular text-[#6E6C66]">
                                  {formatChatTime(msg.createdAt)}
                                </span>
                              </div>
                              <div
                                className={`max-w-[85%] px-2.5 py-1.5 rounded-lg text-xs leading-relaxed break-words select-text ${
                                  isMine
                                    ? 'bg-[#D4A359]/20 border border-[#D4A359]/40 text-[#F4F1EA]'
                                    : 'bg-[#191D28] border border-white/10 text-[#E6E2D8]'
                                }`}
                              >
                                {msg.text}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Quick Sportsmanship Replies */}
                    <div className="flex flex-wrap gap-1">
                      {QUICK_CHAT_PHRASES.map((phrase) => (
                        <button
                          key={phrase}
                          type="button"
                          disabled={sendingChat || !isOnlineNetwork}
                          onClick={() => handleSendChat(phrase)}
                          className="px-2 py-1 rounded bg-[#1B1F2C] hover:bg-[#252A3B] border border-white/8 text-[10px] text-[#D6D2C9] hover:text-[#F4F1EA] disabled:opacity-40 transition-colors cursor-pointer"
                        >
                          {phrase}
                        </button>
                      ))}
                    </div>

                    {chatError && <p className="text-[11px] text-red-400">{chatError}</p>}

                    {/* Composer */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSendChat();
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={chatDraft}
                        onChange={(e) => setChatDraft(e.target.value.slice(0, 300))}
                        maxLength={300}
                        placeholder="Message opponent..."
                        disabled={sendingChat || !isOnlineNetwork}
                        className="flex-1 min-w-0 rounded-md bg-[#0E1017] border border-white/12 px-2.5 py-1.5 text-xs text-[#F4F1EA] placeholder:text-[#6E6C66] focus:outline-none focus:border-[#D4A359]"
                      />
                      <button
                        type="submit"
                        disabled={sendingChat || !chatDraft.trim() || !isOnlineNetwork}
                        aria-label="Send chat message"
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md bg-[#D4A359] hover:bg-[#E2B56E] disabled:opacity-40 text-[#111216] text-xs font-semibold transition-colors cursor-pointer shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </section>
                )}

              {/* Create Online Match */}
              <section className="p-3.5 rounded-lg bg-[#151822] border border-white/8 space-y-3">
                <h4 className="text-xs font-semibold text-[#F4F1EA]">Create Live Match</h4>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'w', label: 'White' },
                      { id: 'random', label: 'Random' },
                      { id: 'b', label: 'Black' },
                    ] as const
                  ).map((side) => (
                    <button
                      key={side.id}
                      type="button"
                      onClick={() => setPreferredColor(side.id)}
                      className={`py-1.5 rounded-md text-xs border transition-colors cursor-pointer ${
                        preferredColor === side.id
                          ? 'bg-[#D4A359]/18 border-[#D4A359] text-[#F4F1EA] font-semibold'
                          : 'bg-[#101219] border-white/8 text-[#9C9990] hover:text-[#F4F1EA]'
                      }`}
                    >
                      {side.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {TIME_CONTROLS.filter((t) =>
                    ['untimed', '3+2', '5+0', '10+0', '15+10'].includes(t.id)
                  ).map((tc) => (
                    <button
                      key={tc.id}
                      type="button"
                      onClick={() => setTimeControlId(tc.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-mono-tabular border cursor-pointer ${
                        timeControlId === tc.id
                          ? 'bg-[#D4A359] text-[#111216] border-[#D4A359] font-semibold'
                          : 'bg-[#101219] text-[#C8C4BA] border-white/8 hover:border-white/20'
                      }`}
                    >
                      {tc.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs pt-0.5">
                  <span className="text-[#B8B4A9]">List in Public Lobby</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isPublicRoom}
                    onClick={() => setIsPublicRoom((v) => !v)}
                    className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${
                      isPublicRoom ? 'bg-[#D4A359]' : 'bg-[#2A2E3B]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#101219] transition-transform ${
                        isPublicRoom ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={busyAction === 'create' || !playerProfile}
                  onClick={handleCreate}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-[#D4A359] hover:bg-[#E2B56E] disabled:opacity-45 text-[#111216] text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {busyAction === 'create'
                      ? 'Creating Room...'
                      : isPublicRoom
                        ? 'Create Public Match'
                        : 'Create Private Invite Room'}
                  </span>
                </button>
              </section>

              {/* Join Private / Public Room by Code */}
              <section className="space-y-2">
                <h4 className="text-xs font-semibold text-[#F4F1EA]">Join by Room Code</h4>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="6-CHAR CODE"
                    className="flex-1 rounded-lg bg-[#151822] border border-white/10 px-3 py-2 text-xs font-mono-tabular uppercase tracking-widest text-[#F4F1EA] placeholder:text-[#6E6C66] focus:outline-none focus:border-[#D4A359]"
                  />
                  <button
                    type="button"
                    disabled={busyAction === 'join' || joinCode.trim().length < 6}
                    onClick={() => handleJoinByCode(joinCode)}
                    className="px-3.5 py-2 rounded-lg bg-[#1E2230] hover:bg-[#282D3E] disabled:opacity-40 border border-white/10 text-xs font-semibold text-[#F4F1EA] cursor-pointer"
                  >
                    Join
                  </button>
                </div>
              </section>

              {/* Active / Waiting Matches to Resume */}
              {ongoingMyMatches.length > 0 && (
                <section className="space-y-2 pt-2 border-t border-white/10">
                  <h4 className="text-xs font-semibold text-[#F4F1EA]">Your Ongoing Matches</h4>
                  <div className="space-y-1.5">
                    {ongoingMyMatches.map((m) => {
                      const isCurrent = activeOnlineMatch?.matchId === m.matchId;
                      const oppName = m.whiteUid === authUser?.uid ? m.blackName : m.whiteName;
                      return (
                        <button
                          key={m.matchId}
                          type="button"
                          onClick={() => onOpenExistingMatch(m)}
                          className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                            isCurrent
                              ? 'bg-[#D4A359]/18 border-[#D4A359]'
                              : 'bg-[#151822] border-white/8 hover:border-white/20'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[#F4F1EA] truncate">
                              vs {oppName}
                            </span>
                            <span className="font-mono-tabular text-[11px] text-[#D4A359] shrink-0">
                              {m.status === 'waiting' ? `Code ${m.roomCode}` : `${m.moveCount} plies`}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between text-[11px] text-[#9C9990]">
                            <span>{m.timeControlId}</span>
                            <span>{m.status === 'waiting' ? 'Waiting...' : 'Live Board'}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Open Public Lobby */}
              <section className="space-y-2 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-[#F4F1EA]">Open Public Lobby</h4>
                  <span className="text-[11px] font-mono-tabular text-[#9C9990]">
                    {openMatches.filter((m) => m.creatorUid !== authUser?.uid).length} open
                  </span>
                </div>
                {openMatches.filter((m) => m.creatorUid !== authUser?.uid).length === 0 ? (
                  <p className="text-xs text-[#9C9990] py-3 text-center bg-[#141720] rounded-lg border border-white/6">
                    No open challenges right now. Create a public match or share a room code with a
                    friend.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {openMatches
                      .filter((m) => m.creatorUid !== authUser?.uid)
                      .map((m) => {
                        const hostName = m.whiteUid ? m.whiteName : m.blackName;
                        const hostRating = m.whiteUid ? m.whiteRating : m.blackRating;
                        const joinSeat = m.blackUid === '' ? 'Black' : 'White';
                        return (
                          <div
                            key={m.matchId}
                            className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#151822] border border-white/8"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[#F4F1EA] truncate">
                                {hostName}{' '}
                                <span className="font-mono-tabular text-[#D4A359]">
                                  ({hostRating})
                                </span>
                              </div>
                              <div className="text-[11px] text-[#9C9990] font-mono-tabular">
                                {m.timeControlId} · Play as {joinSeat}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busyAction === 'join'}
                              onClick={() => handleJoinByCode(m.roomCode)}
                              className="px-3 py-1.5 rounded-md bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] text-xs font-semibold cursor-pointer shrink-0"
                            >
                              Accept
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* SUB-VIEW 2: GLOBAL ELO RANKINGS LEADERBOARD */}
          {subView === 'rankings' && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-[#F4F1EA]">Global Elo Leaderboard</h4>
                  <p className="text-[11px] text-[#9C9990]">
                    Live ratings calculated from verified online matches
                  </p>
                </div>
                <span className="text-[11px] font-mono-tabular text-[#D4A359]">
                  {leaderboard.length} players
                </span>
              </div>

              {!authUser ? (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-lg bg-[#151822] border border-white/10 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-[#F4F1EA]">
                        Your Local Studio Benchmark
                      </div>
                      <div className="text-[11px] text-[#9C9990]">
                        {activeDisplayName} · {effectiveWins}W-{effectiveLosses}L-{effectiveDraws}D
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-base font-mono-tabular font-bold text-[#D4A359]">
                        {activeRating}
                      </div>
                      <div className="text-[10px] text-[#9C9990]">Est. Rating</div>
                    </div>
                  </div>
                  {renderAuthCard()}
                </div>
              ) : leaderboard.length === 0 ? (
                <p className="text-xs text-[#9C9990] py-6 text-center">
                  Loading player rankings...
                </p>
              ) : (
                <div className="space-y-1.5">
                  {leaderboard.map((p, idx) => {
                    const isMe = p.uid === authUser?.uid;
                    const rankNum = idx + 1;
                    const tier = getRankTier(p.rating);
                    const pWinPct =
                      p.gamesPlayed > 0 ? Math.round((p.wins / p.gamesPlayed) * 100) : 0;
                    return (
                      <div
                        key={p.uid}
                        className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg border ${
                          isMe
                            ? 'bg-[#D4A359]/14 border-[#D4A359]/60'
                            : 'bg-[#151822] border-white/8'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-6 text-center font-mono-tabular text-xs font-bold shrink-0 ${
                              rankNum === 1
                                ? 'text-[#F6C86E]'
                                : rankNum === 2
                                  ? 'text-[#D6DCE6]'
                                  : rankNum === 3
                                    ? 'text-[#D99B66]'
                                    : 'text-[#7D7A72]'
                            }`}
                          >
                            #{rankNum}
                          </span>
                          {p.photoURL ? (
                            <img
                              src={p.photoURL}
                              alt={p.displayName}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full object-cover border border-white/15 shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-[#242836] flex items-center justify-center text-[10px] font-semibold text-[#D4A359] shrink-0">
                              {p.displayName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[#F4F1EA] truncate flex items-center gap-1">
                              <span>{p.displayName}</span>
                              {rankNum === 1 && <Crown className="w-3 h-3 text-[#F6C86E] shrink-0" />}
                            </div>
                            <div className="text-[10px] text-[#9C9990] font-mono-tabular">
                              <span className={tier.colorClass}>{tier.label}</span> · {p.wins}W-
                              {p.losses}L-{p.draws}D ({pWinPct}%)
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-sm font-mono-tabular font-bold text-[#D4A359]">
                            {p.rating}
                          </div>
                          <div className="text-[10px] font-mono-tabular text-[#7D7A72]">
                            Peak {p.peakRating}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* SUB-VIEW 3: PLAYER PROFILE, WIN/LOSS CALCULATION & ACCOUNT AUTH */}
          {subView === 'profile' && (
            <div className="space-y-4">
              {/* Career Rating & Win/Loss/Draw Breakdown */}
              <section className="p-3.5 rounded-lg bg-[#151822] border border-white/10 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-[#9C9990]">
                      {playerProfile ? 'Official Online Rating' : 'Local Studio Rating'}
                    </div>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-2xl font-mono-tabular font-bold text-[#D4A359]">
                        {activeRating}
                      </span>
                      <span className={`text-xs font-semibold ${getRankTier(activeRating).colorClass}`}>
                        {getRankTier(activeRating).label}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <button
                      type="button"
                      onClick={handleGenerateShareCard}
                      aria-label="Share profile summary card"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#D4A359]/18 hover:bg-[#D4A359]/30 border border-[#D4A359]/45 text-[11px] font-semibold text-[#E8C884] transition-colors cursor-pointer"
                    >
                      <Share2 className="w-3 h-3" />
                      <span>Share Card</span>
                    </button>
                    <div className="text-[11px] font-mono-tabular text-[#9C9990]">
                      Peak {activePeakRating} · {myRankPosition > 0 ? `#${myRankPosition}` : playerProfile ? 'Unranked' : 'Offline Profile'}
                    </div>
                  </div>
                </div>

                {/* Win / Draw / Loss Ratio Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                    <span className="text-emerald-400">Wins {effectiveWins} ({winPct}%)</span>
                    <span className="text-[#B8B4A9]">Draws {effectiveDraws}</span>
                    <span className="text-rose-400">Losses {effectiveLosses}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#242836] overflow-hidden flex">
                    {totalGames > 0 ? (
                      <>
                        <div className="bg-emerald-500 h-full" style={{ width: `${winPct}%` }} />
                        <div className="bg-[#9C9990] h-full" style={{ width: `${drawPct}%` }} />
                        <div className="bg-rose-500 h-full" style={{ width: `${lossPct}%` }} />
                      </>
                    ) : (
                      <div className="bg-[#2E3342] h-full w-full" />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="p-2 rounded-md bg-[#101219] border border-white/6">
                    <div className="text-[10px] text-[#9C9990]">Matches</div>
                    <div className="text-sm font-mono-tabular font-semibold text-[#F4F1EA]">
                      {totalGames}
                    </div>
                  </div>
                  <div className="p-2 rounded-md bg-[#101219] border border-white/6">
                    <div className="text-[10px] text-[#9C9990] inline-flex items-center gap-1">
                      <Flame className="w-3 h-3 text-amber-400" />
                      Streak
                    </div>
                    <div className="text-sm font-mono-tabular font-semibold text-[#F4F1EA]">
                      {playerProfile?.winStreak ?? streakSummary.currentDays}
                    </div>
                  </div>
                  <div className="p-2 rounded-md bg-[#101219] border border-white/6">
                    <div className="text-[10px] text-[#9C9990]">Best Streak</div>
                    <div className="text-sm font-mono-tabular font-semibold text-[#D4A359]">
                      {playerProfile?.bestStreak ?? streakSummary.currentDays}
                    </div>
                  </div>
                </div>
              </section>

              {/* Account Authentication Gate (if signed out or verification pending) */}
              {renderAuthCard()}

              {/* Shareable Summary Card Preview & PNG Download */}
              {renderShareCardPreview()}

              {/* Consecutive-Day Puzzle Streak & Achievement Progress */}
              {renderPuzzleStreakCard(false)}

              {/* Editable Display Name & Bio (Always works offline & online) */}
              <section className="p-3.5 rounded-lg bg-[#151822] border border-white/8 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-[#F4F1EA]">Player Identity</h4>
                  {!editingProfile && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftName(activeDisplayName);
                        setDraftBio(activeBio);
                        setEditingProfile(true);
                      }}
                      className="text-[11px] text-[#D4A359] hover:underline cursor-pointer"
                    >
                      Edit Profile
                    </button>
                  )}
                </div>

                {editingProfile ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      maxLength={48}
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder="Display name"
                      className="w-full rounded-md bg-[#101219] border border-white/12 px-2.5 py-1.5 text-xs text-[#F4F1EA] focus:outline-none focus:border-[#D4A359]"
                    />
                    <textarea
                      rows={2}
                      maxLength={160}
                      value={draftBio}
                      onChange={(e) => setDraftBio(e.target.value)}
                      placeholder="Short player bio or club tagline..."
                      className="w-full rounded-md bg-[#101219] border border-white/12 px-2.5 py-1.5 text-xs text-[#F4F1EA] focus:outline-none focus:border-[#D4A359]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyAction === 'profile'}
                        onClick={handleSaveProfile}
                        className="flex-1 py-1.5 rounded-md bg-[#D4A359] text-[#111216] text-xs font-semibold cursor-pointer"
                      >
                        {busyAction === 'profile' ? 'Saving...' : 'Save Changes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingProfile(false)}
                        className="px-3 py-1.5 rounded-md bg-white/8 text-xs text-[#C8C4BA] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1 text-xs">
                    <div className="text-[#E6E2D8] font-medium">{activeDisplayName}</div>
                    <p className="text-[#9C9990] leading-relaxed">
                      {activeBio || 'No bio set yet.'}
                    </p>
                    {authUser?.email && (
                      <div className="text-[11px] text-[#7D7A72] pt-1">
                        Account: {authUser.email} {authUser.emailVerified ? '(Verified)' : '(Unverified)'}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Recent Online Match History */}
              {authUser && (
                <section className="space-y-2 pt-2 border-t border-white/10">
                  <h4 className="text-xs font-semibold text-[#F4F1EA]">Recent Online Matches</h4>
                  {finishedMyMatches.length === 0 ? (
                    <p className="text-xs text-[#9C9990]">
                      Completed online matches appear here with Elo deltas and full board replay.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {finishedMyMatches.slice(0, 12).map((m) => {
                        const isWhite = m.whiteUid === authUser.uid;
                        const oppName = isWhite ? m.blackName : m.whiteName;
                        const myDelta = isWhite ? m.whiteEloDelta : m.blackEloDelta;
                        const outcome =
                          m.winner === 'draw'
                            ? 'Draw'
                            : (isWhite && m.winner === 'w') || (!isWhite && m.winner === 'b')
                              ? 'Win'
                              : 'Loss';
                        const outcomeColor =
                          outcome === 'Win'
                            ? 'text-emerald-400'
                            : outcome === 'Loss'
                              ? 'text-rose-400'
                              : 'text-[#B8B4A9]';

                        return (
                          <div
                            key={m.matchId}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#151822] border border-white/8"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-xs">
                                <span className={`font-semibold ${outcomeColor}`}>{outcome}</span>
                                <span className="text-[#F4F1EA] truncate">vs {oppName}</span>
                              </div>
                              <div className="text-[11px] text-[#9C9990] font-mono-tabular">
                                {m.endReason} · {myDelta >= 0 ? `+${myDelta}` : myDelta} Elo
                              </div>
                            </div>
                            {m.pgn && (
                              <button
                                type="button"
                                onClick={() => onReplayOnlineMatch(m)}
                                title="Replay match on board"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1E2230] hover:bg-[#2A3042] text-[11px] text-[#E6E2D8] cursor-pointer shrink-0"
                              >
                                <Play className="w-2.5 h-2.5 text-[#D4A359]" />
                                <span>Replay</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Sign Out (when signed in & verified) */}
              {authUser && authUser.emailVerified && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    void onSignOut();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-lg bg-[#1A1D27] hover:bg-red-500/15 border border-white/10 text-xs text-[#C8C4BA] hover:text-red-300 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out (Switch to Offline Mode)</span>
                </button>
              )}
            </div>
          )}
    </div>
  );
}
