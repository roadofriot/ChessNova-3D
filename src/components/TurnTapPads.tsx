import type { Color } from 'chess.js';
import { Bot, Check, Hand, RotateCcw, Timer, Undo2, User, Users, Globe } from 'lucide-react';
import type { GameMode } from '../types/chess';

interface TurnTapPadsProps {
  mode: GameMode;
  topColor: Color;
  bottomColor: Color;
  topName: string;
  bottomName: string;
  turnColor: Color;
  activeClockSide: Color;
  showClocks: boolean;
  clocks: { w: number; b: number };
  gameOver: boolean;
  sanCount: number;
  touchClockEnabled: boolean;
  awaitingClockPunch: Color | null;
  botTappingSide: Color | null;
  pendingOnlineMoveSan: string | null;
  onlineMovePending: boolean;
  myOnlineColor: Color | null;
  playerColor: Color;
  aiThinking: boolean;
  onPunchClock: (side: Color) => void;
  onCancelPendingOnlineMove?: () => void;
  onToggleTouchClock?: () => void;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.ceil(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function TurnTapPads({
  mode,
  topColor,
  bottomColor,
  topName,
  bottomName,
  turnColor,
  activeClockSide,
  showClocks,
  clocks,
  gameOver,
  sanCount,
  touchClockEnabled,
  awaitingClockPunch,
  botTappingSide,
  pendingOnlineMoveSan,
  onlineMovePending,
  myOnlineColor,
  playerColor,
  aiThinking,
  onPunchClock,
  onCancelPendingOnlineMove,
  onToggleTouchClock,
}: TurnTapPadsProps) {
  const isPadMode = mode === 'local' || mode === 'ai' || mode === 'online' || mode === 'bot';
  if (!isPadMode) return null;

  const getPadState = (side: Color) => {
    const isBotSide =
      mode === 'bot' || (mode === 'ai' && side !== playerColor);
    const isOnlineOpponent = mode === 'online' && myOnlineColor && side !== myOnlineColor;
    const isOnlineMine = mode === 'online' && myOnlineColor && side === myOnlineColor;

    const needsHumanTap =
      !gameOver &&
      ((awaitingClockPunch === side && !isBotSide && !isOnlineOpponent) ||
        (Boolean(pendingOnlineMoveSan) && Boolean(isOnlineMine)));

    const isBotTapping = !gameOver && botTappingSide === side;
    const isTurnActive = !gameOver && activeClockSide === side;
    const isLowTime =
      showClocks &&
      !gameOver &&
      sanCount > 0 &&
      isTurnActive &&
      clocks[side] > 0 &&
      clocks[side] <= 10;

    let statusText = 'Waiting';
    if (gameOver) {
      statusText = 'Finished';
    } else if (needsHumanTap) {
      statusText = pendingOnlineMoveSan
        ? `Tap to Send ${pendingOnlineMoveSan}`
        : 'Tap to Pass Turn';
    } else if (isBotTapping) {
      statusText = 'Bot Tapping...';
    } else if (isBotSide && aiThinking && turnColor === side) {
      statusText = 'Bot Thinking...';
    } else if (onlineMovePending && isOnlineMine) {
      statusText = 'Sending...';
    } else if (isTurnActive) {
      if (isBotSide) statusText = 'Bot Turn';
      else if (isOnlineOpponent) statusText = 'Opponent Turn';
      else statusText = 'Make Move';
    }

    return {
      isBotSide,
      isOnlineMine: Boolean(isOnlineMine),
      needsHumanTap,
      isBotTapping,
      isTurnActive,
      isLowTime,
      statusText,
      name: side === topColor ? topName : bottomName,
    };
  };

  const topPad = getPadState(topColor);
  const bottomPad = getPadState(bottomColor);

  const ModeIcon =
    mode === 'local' ? Users : mode === 'online' ? Globe : mode === 'bot' ? Bot : User;

  const renderDesktopSidePad = (side: Color, pad: ReturnType<typeof getPadState>, align: 'left' | 'right') => {
    const canClick = pad.needsHumanTap && !onlineMovePending;
    return (
      <div
        className={`hidden md:flex fixed top-1/2 -translate-y-1/2 z-20 pointer-events-auto flex-col gap-1.5 ${
          align === 'left' ? 'left-2.5' : 'right-2.5'
        } w-[134px] lg:w-[148px]`}
      >
        <button
          type="button"
          disabled={!canClick}
          onClick={() => onPunchClock(side)}
          title={
            canClick
              ? `Tap here (or press Space) to finish ${pad.name}'s turn`
              : `${pad.name} · ${pad.statusText}`
          }
          className={`group relative w-full rounded-xl border p-3 text-left transition-all duration-150 flex flex-col justify-between min-h-[168px] shadow-xl ${
            pad.needsHumanTap
              ? 'bg-[#26231C] border-[#D4A359] ring-2 ring-[#D4A359]/45 cursor-pointer hover:bg-[#302B20] active:scale-[0.98]'
              : pad.isBotTapping
                ? 'bg-[#1D2430] border-emerald-400/70 ring-2 ring-emerald-400/35'
                : pad.isLowTime
                  ? 'bg-[#22161A] border-red-400/75 ring-1 ring-red-400/40'
                  : pad.isTurnActive
                    ? 'bg-[#1A1D26]/95 border-[#D4A359]/50'
                    : 'bg-[#14171F]/88 border-white/10 opacity-80'
          }`}
        >
          {/* Header: Piece badge + Player Name */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-semibold text-[#9C9990]">
                <span
                  className={`w-2.5 h-2.5 rounded-[3px] border shrink-0 ${
                    side === 'w'
                      ? 'bg-[#F4EFE3] border-black/30'
                      : 'bg-[#1B1E27] border-[#D4A359]/80'
                  }`}
                />
                {side === 'w' ? 'White' : 'Black'}
              </span>
              {pad.isBotSide ? (
                <Bot className="w-3.5 h-3.5 text-[#D4A359]/80 shrink-0" />
              ) : (
                <ModeIcon className="w-3.5 h-3.5 text-[#9C9990] shrink-0" />
              )}
            </div>
            <div className="text-xs font-semibold text-[#F4F1EA] truncate">{pad.name}</div>
          </div>

          {/* Center: Digital Clock or Turn Badge */}
          <div className="my-2.5 py-2 px-2 rounded-lg bg-[#0D0F15]/90 border border-white/8 text-center">
            {showClocks ? (
              <div
                className={`font-mono-tabular text-xl font-bold tracking-tight leading-none ${
                  pad.isLowTime
                    ? 'text-red-400 animate-pulse'
                    : pad.needsHumanTap
                      ? 'text-[#F4CB79]'
                      : pad.isTurnActive
                        ? 'text-[#F4F1EA]'
                        : 'text-[#8D8A82]'
                }`}
              >
                {formatClock(clocks[side])}
              </div>
            ) : (
              <div className="text-[11px] font-mono-tabular font-semibold text-[#C8C4BA]">
                {pad.isTurnActive ? 'ACTIVE' : 'STANDBY'}
              </div>
            )}
            {pad.isLowTime && (
              <div className="mt-1 text-[9px] font-semibold uppercase tracking-wider text-red-400">
                Low Time
              </div>
            )}
          </div>

          {/* Bottom: Tactile Tap Callout Surface */}
          <div
            className={`w-full py-2 px-2 rounded-lg text-center text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              pad.needsHumanTap
                ? 'bg-[#D4A359] text-[#111216] animate-pulse'
                : pad.isBotTapping
                  ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                  : pad.isTurnActive
                    ? 'bg-white/8 text-[#E8C884]'
                    : 'bg-white/4 text-[#7D7A72]'
            }`}
          >
            {pad.needsHumanTap ? (
              <>
                <Hand className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{pendingOnlineMoveSan ? 'TAP SEND' : 'TAP PAD'}</span>
              </>
            ) : pad.isBotTapping ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">BOT TAPPED</span>
              </>
            ) : (
              <span className="truncate">{pad.statusText}</span>
            )}
          </div>
        </button>

        {/* Cancel Staged Online Move (before tapping pad) */}
        {pendingOnlineMoveSan && pad.isOnlineMine && onCancelPendingOnlineMove && (
          <button
            type="button"
            onClick={onCancelPendingOnlineMove}
            className="w-full inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[#161922]/95 hover:bg-[#222634] border border-white/12 text-[10px] font-medium text-[#C8C4BA] hover:text-[#F4F1EA] cursor-pointer"
          >
            <Undo2 className="w-3 h-3" />
            <span>Undo {pendingOnlineMoveSan}</span>
          </button>
        )}

        {/* Compact Tap/Auto Mode Switch on Bottom Player's Side Pad */}
        {align === 'left' &&
          (mode === 'ai' || mode === 'local' || mode === 'online') &&
          onToggleTouchClock && (
            <button
              type="button"
              onClick={onToggleTouchClock}
              title={
                touchClockEnabled
                  ? 'Tap Pad ON: Tap pad after moving to pass turn'
                  : 'Auto Pass ON: Turn passes automatically after moving'
              }
              className="w-full inline-flex items-center justify-center gap-1.5 py-1 px-2 rounded-lg bg-[#14171F]/88 hover:bg-[#1D212D] border border-white/10 text-[10px] text-[#9C9990] hover:text-[#F4F1EA] transition-colors cursor-pointer"
            >
              {touchClockEnabled ? (
                <>
                  <Hand className="w-3 h-3 text-[#D4A359]" />
                  <span>Tap Pad: ON</span>
                </>
              ) : (
                <>
                  <Timer className="w-3 h-3 text-[#9C9990]" />
                  <span>Auto Pass</span>
                </>
              )}
            </button>
          )}
      </div>
    );
  };

  const renderMobilePortraitStrip = (
    side: Color,
    pad: ReturnType<typeof getPadState>,
    position: 'top' | 'bottom'
  ) => {
    const canClick = pad.needsHumanTap && !onlineMovePending;
    return (
      <div
        className={`md:hidden fixed left-2 right-2 z-20 pointer-events-auto flex items-center gap-1.5 ${
          position === 'top' ? 'top-10' : 'bottom-8'
        }`}
      >
        <button
          type="button"
          disabled={!canClick}
          onClick={() => onPunchClock(side)}
          className={`flex-1 flex items-center justify-between gap-2 px-3 py-2 rounded-xl border shadow-lg transition-all ${
            pad.needsHumanTap
              ? 'bg-[#28241C] border-[#D4A359] ring-2 ring-[#D4A359]/45 cursor-pointer active:scale-[0.99]'
              : pad.isBotTapping
                ? 'bg-[#1A242D] border-emerald-400/65'
                : pad.isLowTime
                  ? 'bg-[#241519] border-red-400/75'
                  : pad.isTurnActive
                    ? 'bg-[#181B24]/95 border-[#D4A359]/45'
                    : 'bg-[#13161E]/88 border-white/10 opacity-80'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-[3px] border shrink-0 ${
                side === 'w'
                  ? 'bg-[#F4EFE3] border-black/30'
                  : 'bg-[#1B1E27] border-[#D4A359]/80'
              }`}
            />
            <div className="min-w-0 text-left">
              <div className="text-[11px] font-semibold text-[#F4F1EA] truncate">{pad.name}</div>
              <div
                className={`text-[10px] truncate ${
                  pad.needsHumanTap
                    ? 'text-[#F4CB79] font-semibold'
                    : pad.isBotTapping
                      ? 'text-emerald-300 font-medium'
                      : 'text-[#9C9990]'
                }`}
              >
                {pad.statusText}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {showClocks && (
              <span
                className={`font-mono-tabular text-sm font-bold px-2 py-0.5 rounded-md bg-[#0C0E14] border border-white/8 ${
                  pad.isLowTime
                    ? 'text-red-400 animate-pulse'
                    : pad.needsHumanTap
                      ? 'text-[#F4CB79]'
                      : pad.isTurnActive
                        ? 'text-[#F4F1EA]'
                        : 'text-[#8D8A82]'
                }`}
              >
                {formatClock(clocks[side])}
              </span>
            )}
            {pad.needsHumanTap && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#D4A359] text-[#111216] text-[10px] font-bold uppercase tracking-wide animate-pulse">
                <Hand className="w-3 h-3" />
                Tap
              </span>
            )}
            {pad.isBotTapping && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold">
                <Check className="w-3 h-3" />
                Tapped
              </span>
            )}
          </div>
        </button>

        {pendingOnlineMoveSan && pad.isOnlineMine && onCancelPendingOnlineMove && (
          <button
            type="button"
            onClick={onCancelPendingOnlineMove}
            aria-label="Cancel staged move"
            title="Cancel move before sending"
            className="p-2.5 rounded-xl bg-[#181B24]/95 border border-white/12 text-[#C8C4BA] hover:text-[#F4F1EA] cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}

        {position === 'bottom' &&
          !pendingOnlineMoveSan &&
          (mode === 'ai' || mode === 'local' || mode === 'online') &&
          onToggleTouchClock && (
            <button
              type="button"
              onClick={onToggleTouchClock}
              aria-label={touchClockEnabled ? 'Switch to Auto Pass' : 'Switch to Tap Pad'}
              title={
                touchClockEnabled
                  ? 'Tap Pad ON: tap pad after moving to pass turn'
                  : 'Auto Pass ON: turn passes automatically'
              }
              className="px-2 py-2.5 rounded-xl bg-[#161922]/95 border border-white/12 text-[10px] font-semibold text-[#C8C4BA] hover:text-[#F4F1EA] flex flex-col items-center justify-center gap-0.5 cursor-pointer shrink-0"
            >
              {touchClockEnabled ? (
                <>
                  <Hand className="w-3.5 h-3.5 text-[#D4A359]" />
                  <span className="leading-none text-[9px] text-[#E8C884]">Tap</span>
                </>
              ) : (
                <>
                  <Timer className="w-3.5 h-3.5 text-[#9C9990]" />
                  <span className="leading-none text-[9px]">Auto</span>
                </>
              )}
            </button>
          )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none">
      {/* Desktop / Landscape: Left & Right dark-gray side tap containers */}
      {renderDesktopSidePad(bottomColor, bottomPad, 'left')}
      {renderDesktopSidePad(topColor, topPad, 'right')}

      {/* Mobile Portrait: Top & Bottom dark-gray tap strips surrounding the board */}
      {renderMobilePortraitStrip(topColor, topPad, 'top')}
      {renderMobilePortraitStrip(bottomColor, bottomPad, 'bottom')}
    </div>
  );
}
