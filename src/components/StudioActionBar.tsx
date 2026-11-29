import {
  Plus,
  Globe,
  User,
  Lightbulb,
  Undo2,
  Volume2,
  VolumeX,
  Mic,
  BookOpen,
  SlidersHorizontal,
} from 'lucide-react';

interface StudioActionBarProps {
  onNewGame: () => void;
  onOpenOnline: () => void;
  onOpenProfile: () => void;
  onRequestHint: () => void;
  onUndo: () => void;
  onOpenMoves: () => void;
  onOpenVoiceAudio: () => void;
  onToggleControls: () => void;
  hintDisabled: boolean;
  undoDisabled: boolean;
  hasActiveHint: boolean;
  audioMuted: boolean;
  voiceEnabled: boolean;
  isOnlineActive: boolean;
  isSignedIn: boolean;
}

/**
 * Highlighted, thumb-friendly bottom Studio dock for mobile and desktop gameplay.
 * Keeps essential actions (New, Online, Profile, Voice/Audio, Hint, Undo, Tools)
 * immediately visible without obscuring the 3D chess board.
 */
export function StudioActionBar({
  onNewGame,
  onOpenOnline,
  onOpenProfile,
  onRequestHint,
  onUndo,
  onOpenMoves,
  onOpenVoiceAudio,
  onToggleControls,
  hintDisabled,
  undoDisabled,
  hasActiveHint,
  audioMuted,
  voiceEnabled,
  isOnlineActive,
  isSignedIn,
}: StudioActionBarProps) {
  return (
    <nav
      aria-label="Quick Studio Actions"
      className="hud-reveal-down pointer-events-auto w-full max-w-[min(680px,97vw)] bg-[#101219]/92 border border-[#D4A359]/35 rounded-xl p-1 shadow-2xl grid grid-cols-7 gap-1"
    >
      <button
        type="button"
        onClick={onNewGame}
        title="New Match"
        className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] font-bold transition-colors cursor-pointer min-h-[42px]"
      >
        <Plus className="w-4 h-4 shrink-0" />
        <span className="text-[9.5px] leading-none tracking-tight">New</span>
      </button>

      <button
        type="button"
        onClick={onOpenOnline}
        title="Online Multiplayer & Rooms"
        className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg border transition-colors cursor-pointer min-h-[42px] ${
          isOnlineActive
            ? 'bg-[#D4A359]/22 border-[#D4A359] text-[#F4F1EA]'
            : 'bg-[#171B26] hover:bg-[#1F2433] border-[#D4A359]/25 text-[#E8C884]'
        }`}
      >
        <Globe className="w-4 h-4 shrink-0 text-[#D4A359]" />
        <span className="text-[9.5px] leading-none tracking-tight">Online</span>
        {isOnlineActive && (
          <span
            className="absolute top-1 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400"
            aria-hidden="true"
          />
        )}
      </button>

      <button
        type="button"
        onClick={onOpenProfile}
        title="Player Profile & Sign In"
        className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg bg-[#171B26] hover:bg-[#1F2433] border border-white/12 text-[#F4F1EA] transition-colors cursor-pointer min-h-[42px]"
      >
        <User className="w-4 h-4 shrink-0 text-[#D4A359]" />
        <span className="text-[9.5px] leading-none tracking-tight">Profile</span>
        <span
          className={`absolute top-1 right-1.5 w-1.5 h-1.5 rounded-full ${
            isSignedIn ? 'bg-emerald-400' : 'bg-amber-400'
          }`}
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        onClick={onOpenVoiceAudio}
        title="Voice & Sound Mixer"
        className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg border transition-colors cursor-pointer min-h-[42px] ${
          !audioMuted && voiceEnabled
            ? 'bg-[#171B26] hover:bg-[#1F2433] border-[#D4A359]/35 text-[#F4F1EA]'
            : 'bg-[#151822] hover:bg-[#1D2230] border-white/10 text-[#9C9990]'
        }`}
      >
        <div className="relative flex items-center">
          {audioMuted ? (
            <VolumeX className="w-4 h-4 text-rose-400" />
          ) : (
            <Volume2 className="w-4 h-4 text-[#D4A359]" />
          )}
          {!audioMuted && voiceEnabled && (
            <Mic className="w-2.5 h-2.5 text-emerald-400 -ml-1 -mt-2" />
          )}
        </div>
        <span className="text-[9.5px] leading-none tracking-tight">Voice</span>
      </button>

      <button
        type="button"
        disabled={hintDisabled}
        onClick={onRequestHint}
        title="Progressive Tactical Hint (I)"
        className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg border transition-colors cursor-pointer min-h-[42px] disabled:opacity-35 ${
          hasActiveHint
            ? 'bg-[#D4A359]/25 border-[#D4A359] text-[#F4F1EA]'
            : 'bg-[#171B26] hover:bg-[#1F2433] border-[#D4A359]/25 text-[#E8C884]'
        }`}
      >
        <Lightbulb className="w-4 h-4 shrink-0 text-[#D4A359]" />
        <span className="text-[9.5px] leading-none tracking-tight">Hint</span>
      </button>

      <button
        type="button"
        disabled={undoDisabled}
        onClick={onUndo}
        onContextMenu={(e) => {
          e.preventDefault();
          onOpenMoves();
        }}
        title="Undo Last Move (Z)"
        className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg bg-[#171B26] hover:bg-[#1F2433] border border-white/10 text-[#E6E2D8] disabled:opacity-35 transition-colors cursor-pointer min-h-[42px]"
      >
        <Undo2 className="w-4 h-4 shrink-0" />
        <span className="text-[9.5px] leading-none tracking-tight">Undo</span>
      </button>

      <button
        type="button"
        onClick={onToggleControls}
        title="More Tools: Coach, Moves, 2D/3D, Camera & Settings"
        aria-label="Open controls popup"
        className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg bg-[#171B26] hover:bg-[#1F2433] border border-white/12 text-[#F4F1EA] transition-colors cursor-pointer min-h-[42px]"
      >
        <div className="relative flex items-center gap-0.5">
          <BookOpen className="w-3.5 h-3.5 text-[#D4A359]" />
          <SlidersHorizontal className="w-3 h-3 text-[#C8C4BA]" />
        </div>
        <span className="text-[9.5px] leading-none tracking-tight">More</span>
      </button>
    </nav>
  );
}
