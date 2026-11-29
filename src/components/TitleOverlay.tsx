import {
  Play,
  Swords,
  Puzzle,
  Compass,
  Globe,
  GraduationCap,
  Bot,
  User,
  Volume2,
  VolumeX,
  SlidersHorizontal,
} from 'lucide-react';
import type { GameMode } from '../types/chess';

interface TitleOverlayProps {
  hasSavedGame: boolean;
  playerName: string;
  playerRating: number;
  isSignedIn: boolean;
  audioMuted: boolean;
  onStartPrimary: () => void;
  onResumeSaved: () => void;
  onQuickMode: (mode: GameMode) => void;
  onOpenProfile: () => void;
  onToggleAudio: () => void;
  onOpenSettings: () => void;
}

export function TitleOverlay({
  hasSavedGame,
  playerName,
  playerRating,
  isSignedIn,
  audioMuted,
  onStartPrimary,
  onResumeSaved,
  onQuickMode,
  onOpenProfile,
  onToggleAudio,
  onOpenSettings,
}: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-8">
      {/* Subtle architectural vignette framing the live 3D board without blurring WebGL */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 52% 48%, rgba(11,12,16,0.06) 28%, rgba(11,12,16,0.78) 88%, rgba(11,12,16,0.94) 100%)',
        }}
      />

      {/* Top Bar: Crown-Knight Title Lockup + Highlighted Profile & Audio Pills */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-3 pointer-events-auto">
        <div className="flex items-center gap-3 sm:gap-4 max-w-xl">
          {/* Bespoke inline SVG Crown-Knight Architectural Crest */}
          <svg
            viewBox="0 0 64 64"
            className="w-11 h-11 sm:w-14 sm:h-14 shrink-0"
            aria-hidden="true"
          >
            <rect
              x="4"
              y="4"
              width="56"
              height="56"
              rx="10"
              fill="#12141A"
              stroke="#D4A359"
              strokeWidth="1.5"
            />
            <rect
              x="9"
              y="9"
              width="46"
              height="46"
              rx="6"
              fill="none"
              stroke="#D4A359"
              strokeOpacity="0.35"
              strokeWidth="1"
            />
            <path
              d="M32 14v7M28.5 17.5h7"
              stroke="#E9C682"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M20 47h24v-3.5H20V47zm3-5.5h18l2.5-15-6.5 4.5-5-8.5-5 8.5-6.5-4.5 2.5 15z"
              fill="#D4A359"
            />
          </svg>

          <div>
            <h1 className="font-display text-2xl sm:text-5xl font-semibold tracking-[0.08em] text-[#F4F1EA] leading-none">
              CHESSNOVA <span className="text-[#D4A359]">3D</span>
            </h1>
            <p className="mt-1 text-[11px] sm:text-sm text-[#B8B4A9] tracking-wide">
              Online Ranked · Voice Coach · Touch Clock · Daily Drills
            </p>
          </div>
        </div>

        {/* Highlighted Profile, Voice/Audio & Settings Quick Strip */}
        <div className="flex items-center gap-1.5 bg-[#111319]/92 border border-[#D4A359]/30 rounded-xl p-1 shadow-xl">
          <button
            type="button"
            onClick={onOpenProfile}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#D4A359]/18 hover:bg-[#D4A359]/30 border border-[#D4A359]/45 text-xs font-semibold text-[#F4F1EA] transition-colors cursor-pointer"
          >
            <User className="w-3.5 h-3.5 text-[#D4A359]" />
            <span className="max-w-[96px] truncate">{playerName}</span>
            <span className="font-mono-tabular text-[10px] text-[#D4A359]">
              {isSignedIn ? `${playerRating}` : 'Sign In'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleAudio}
            title={audioMuted ? 'Enable Sound & Voice Audio' : 'Mute Sound & Voice Audio'}
            aria-label={audioMuted ? 'Enable audio' : 'Mute audio'}
            className="p-2 rounded-lg bg-[#181B25] hover:bg-[#222736] border border-white/10 text-[#F4F1EA] cursor-pointer"
          >
            {audioMuted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#D4A359]" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Audio, Voice & Studio Settings"
            aria-label="Open studio settings"
            className="p-2 rounded-lg bg-[#181B25] hover:bg-[#222736] border border-white/10 text-[#C8C4BA] hover:text-[#F4F1EA] cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#D4A359]" />
          </button>
        </div>
      </div>

      {/* Bottom Launch Bar leaving central 3D board showcase open */}
      <div className="relative z-10 flex flex-col items-center gap-4 pb-2 pointer-events-auto">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onStartPrimary}
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] font-semibold text-sm tracking-wide transition-colors cursor-pointer shadow-lg whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            Play Match
          </button>

          {hasSavedGame && (
            <button
              type="button"
              onClick={onResumeSaved}
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg bg-[#161820] hover:bg-[#1E212B] text-[#F4F1EA] border border-[#D4A359]/40 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Resume Game
            </button>
          )}
        </div>

        {/* Clean secondary mode actions */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 bg-[#111319]/92 border border-white/10 rounded-lg p-1.5">
          <button
            type="button"
            onClick={() => onQuickMode('online')}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-[#E8C884] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Globe className="w-3.5 h-3.5 text-[#D4A359]" />
            Online Ranked
          </button>
          <span className="text-white/15" aria-hidden="true">|</span>
          <button
            type="button"
            onClick={() => onQuickMode('opening')}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-[#D6D2C9] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <GraduationCap className="w-3.5 h-3.5 text-[#D4A359]" />
            Opening Trainer
          </button>
          <span className="text-white/15" aria-hidden="true">|</span>
          <button
            type="button"
            onClick={() => onQuickMode('puzzle')}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-[#D6D2C9] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Puzzle className="w-3.5 h-3.5 text-[#D4A359]" />
            Daily Puzzle
          </button>
          <span className="text-white/15" aria-hidden="true">|</span>
          <button
            type="button"
            onClick={() => onQuickMode('local')}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-[#D6D2C9] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Swords className="w-3.5 h-3.5 text-[#D4A359]" />
            Multiplayer 2P
          </button>
          <span className="text-white/15" aria-hidden="true">|</span>
          <button
            type="button"
            onClick={() => onQuickMode('bot')}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-[#D6D2C9] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Bot className="w-3.5 h-3.5 text-[#D4A359]" />
            Bot vs Bot
          </button>
          <span className="text-white/15" aria-hidden="true">|</span>
          <button
            type="button"
            onClick={() => onQuickMode('analysis')}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-[#D6D2C9] hover:text-[#F4F1EA] hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Compass className="w-3.5 h-3.5 text-[#D4A359]" />
            Analysis
          </button>
        </div>

        {/* Single flat control-hint line */}
        <p className="text-[11px] sm:text-xs text-[#9C9990] tracking-wide text-center">
          Click Piece to Move · Drag to Orbit · Scroll Zoom · I Progressive Hint · H Hide HUD · Enter Start
        </p>
      </div>
    </div>
  );
}
