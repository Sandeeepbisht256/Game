import React from 'react';
import { Play, Volume2, VolumeX } from 'lucide-react';

interface TitleOverlayProps {
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  muted,
  onStart,
  onToggleMute,
}) => {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 md:p-10">
      {/* Subtle top-left gradient scrim for crisp contrast against bright snow */}
      <div
        className="fixed inset-x-0 top-0 h-72 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(13, 24, 38, 0.72) 0%, rgba(13, 24, 38, 0.28) 58%, rgba(13, 24, 38, 0) 100%)',
        }}
      />
      <div
        className="fixed inset-x-0 bottom-0 h-44 pointer-events-none"
        style={{
          background:
            'linear-gradient(0deg, rgba(13, 24, 38, 0.76) 0%, rgba(13, 24, 38, 0) 100%)',
        }}
      />

      {/* Top Row: Bespoke Lockup + Mute */}
      <div className="relative flex items-start justify-between gap-6">
        <div className="max-w-lg pointer-events-auto">
          {/* Bespoke Inline SVG Title Lockup */}
          <div className="flex items-center gap-3.5 mb-3">
            <svg
              width="46"
              height="46"
              viewBox="0 0 46 46"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="46" height="46" rx="12" fill="#162538" stroke="#F4B24B" strokeWidth="1.5" />
              {/* V-Plow blade chevron */}
              <path
                d="M11 28L23 19L35 28"
                stroke="#F4B24B"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M15 33H31"
                stroke="#E2EEF9"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              {/* Crisp snowflake spark */}
              <path
                d="M23 9V15M20.4 10.5L25.6 13.5M25.6 10.5L20.4 13.5"
                stroke="#93C5FD"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </svg>
            <div>
              <h1 className="font-display text-4xl md:text-5xl font-extrabold tracking-tight text-white leading-none">
                Frostline
              </h1>
              <p className="text-sm text-sky-100/85 mt-1.5">
                Cozy Alpine Village Snow-Plowing
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#132032]/90 border border-white/15 text-slate-100 hover:bg-[#1b2d45] transition-colors text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4 text-slate-300" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
          <span>{muted ? 'Sound Off' : 'Sound On'}</span>
        </button>
      </div>

      {/* Bottom Action Area (leaves center 3D scene open) */}
      <div className="relative flex flex-col items-center gap-4 pb-2">
        <button
          type="button"
          onClick={onStart}
          className="pointer-events-auto group flex items-center gap-3 px-7 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-display font-bold text-lg shadow-lg transition-all cursor-pointer whitespace-nowrap"
        >
          <Play className="w-5 h-5 fill-slate-950" />
          <span>Start Plowing</span>
        </button>

        <p className="text-xs md:text-sm text-slate-200/90 tracking-wide text-center font-medium">
          WASD / Arrows Drive <span aria-hidden="true" className="mx-1.5 text-slate-400">·</span>
          Space Snow-Burst <span aria-hidden="true" className="mx-1.5 text-slate-400">·</span>
          U Upgrades <span aria-hidden="true" className="mx-1.5 text-slate-400">·</span>
          Esc Pause
        </p>
      </div>
    </div>
  );
};
