import React from 'react';
import { ChevronDown, ChevronUp, Pause, Volume2, VolumeX, Zap } from 'lucide-react';
import { UPGRADE_DEFS, getUpgradeCost, type HudSnapshot, type UpgradeKey } from '../types/game';

interface GameHudProps {
  hud: HudSnapshot;
  dockOpen: boolean;
  onToggleDock: () => void;
  onPurchaseUpgrade: (key: UpgradeKey) => void;
  onToggleMute: () => void;
  onPause: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  dockOpen,
  onToggleDock,
  onPurchaseUpgrade,
  onToggleMute,
  onPause,
}) => {
  const progressRatio = Math.min(1, hud.clearPercent / Math.max(1, hud.targetPercent));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-5">
      {/* Top Perimeter Status Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Shift & Clear Progress */}
        <div className="bg-[#121e2e]/90 border border-white/15 rounded-xl px-4 py-3 min-w-[230px] max-w-[300px] shadow-md">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-300">
            <span className="font-medium text-white truncate">{hud.shiftName}</span>
            <span className="font-mono-num text-slate-400 shrink-0">
              {hud.shiftIndex + 1}/{hud.shiftCount}
            </span>
          </div>

          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono-num text-xl font-bold text-white leading-none">
              {hud.clearPercent}%
            </span>
            <span className="text-xs text-slate-300 font-mono-num">
              Goal {hud.targetPercent}%
            </span>
          </div>

          <div className="mt-2 h-2 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-amber-400 transition-[width] duration-150"
              style={{ width: `${Math.round(progressRatio * 100)}%` }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-xs text-slate-300">
            <span>Driveways</span>
            <span className="font-mono-num font-medium text-emerald-300">
              {hud.drivewaysCleared} / {hud.drivewaysTotal}
            </span>
          </div>
        </div>

        {/* Top-Center Event Toast */}
        <div className="hidden md:flex flex-col items-center pt-1">
          {hud.recentEvent && (
            <div
              key={hud.recentEvent.id}
              className={`px-4 py-1.5 rounded-lg border text-sm font-semibold shadow-md transition-opacity duration-150 ${
                hud.recentEvent.tone === 'bonus'
                  ? 'bg-emerald-950/92 border-emerald-400/40 text-emerald-200'
                  : hud.recentEvent.tone === 'upgrade'
                  ? 'bg-sky-950/92 border-sky-400/40 text-sky-200'
                  : 'bg-[#1a2234]/92 border-amber-400/45 text-amber-200'
              }`}
            >
              {hud.recentEvent.text}
            </div>
          )}
        </div>

        {/* Top-Right: Coins, Combo, Boost, Controls */}
        <div className="flex items-start gap-2.5">
          <div className="bg-[#121e2e]/90 border border-white/15 rounded-xl px-4 py-2.5 shadow-md flex items-center gap-4">
            {/* Frost Coins */}
            <div>
              <div className="text-[11px] text-slate-400 font-medium">Coins</div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <circle cx="8" cy="8" r="7" fill="#F59E0B" />
                  <circle cx="8" cy="8" r="4.5" stroke="#FEF3C7" strokeWidth="1.2" />
                </svg>
                <span className="font-mono-num text-lg font-bold text-amber-300 leading-none">
                  {hud.coins}
                </span>
              </div>
            </div>

            <div className="w-px h-8 bg-white/10" aria-hidden="true" />

            {/* Combo Multiplier */}
            <div className="min-w-[58px]">
              <div className="text-[11px] text-slate-400 font-medium">Combo</div>
              <div
                className={`font-mono-num text-lg font-bold leading-none mt-0.5 ${
                  hud.combo > 1 ? 'text-sky-300' : 'text-slate-400'
                }`}
              >
                x{hud.combo}
              </div>
              <div className="mt-1 h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-[width] duration-75"
                  style={{ width: `${Math.round(hud.comboTimerRatio * 100)}%` }}
                />
              </div>
            </div>

            <div className="w-px h-8 bg-white/10" aria-hidden="true" />

            {/* Boost Gauge */}
            <div className="min-w-[54px]">
              <div className="flex items-center gap-1 text-[11px] text-slate-400 font-medium">
                <Zap className="w-3 h-3 text-amber-300" />
                <span>Boost</span>
              </div>
              <div className="mt-1.5 h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    hud.boostCharge >= 0.45 ? 'bg-amber-400' : 'bg-slate-500'
                  }`}
                  style={{ width: `${Math.round(hud.boostCharge * 100)}%` }}
                />
              </div>
              <div className="text-[10px] text-slate-400 mt-1 font-mono-num">Space</div>
            </div>
          </div>

          <div className="pointer-events-auto flex flex-col gap-1.5">
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause game"
              className="w-10 h-10 rounded-xl bg-[#121e2e]/90 border border-white/15 hover:bg-[#1c2e46] text-slate-100 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="w-10 h-10 rounded-xl bg-[#121e2e]/90 border border-white/15 hover:bg-[#1c2e46] text-slate-100 flex items-center justify-center transition-colors cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Collapsible Upgrade Dock */}
      <div className="flex flex-col items-center">
        <div
          className="pointer-events-auto flex flex-col items-center transition-transform duration-200 ease-out"
          style={{
            transform: dockOpen ? 'translateY(0)' : 'translateY(calc(100% - 34px))',
          }}
        >
          <button
            type="button"
            onClick={onToggleDock}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-t-xl bg-[#121e2e]/95 border border-b-0 border-white/15 text-xs font-medium text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{dockOpen ? 'Hide Upgrades (U)' : 'Upgrades (U)'}</span>
          </button>

          <div className="w-full max-w-[780px] bg-[#121e2e]/95 border border-white/15 rounded-2xl p-3 shadow-xl grid grid-cols-2 md:grid-cols-4 gap-2.5">
            {UPGRADE_DEFS.map((def) => {
              const level = hud.upgrades[def.key];
              const isMax = level >= def.maxLevel;
              const cost = getUpgradeCost(def, level);
              const canBuy = !isMax && hud.coins >= cost;

              return (
                <button
                  key={def.key}
                  type="button"
                  disabled={!canBuy}
                  onClick={() => onPurchaseUpgrade(def.key)}
                  className={`text-left rounded-xl p-2.5 border transition-colors flex flex-col justify-between gap-2 ${
                    isMax
                      ? 'bg-emerald-950/40 border-emerald-500/30 cursor-default'
                      : canBuy
                      ? 'bg-[#1a2b40] hover:bg-[#233a55] border-amber-400/50 cursor-pointer'
                      : 'bg-[#0f1926]/80 border-white/10 opacity-70 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white truncate">{def.label}</span>
                      <span className="font-mono-num text-[11px] text-slate-300 shrink-0">
                        Lv.{level}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-snug line-clamp-1">
                      {def.shortDesc}
                    </p>
                  </div>

                  {/* Level pips + Cost */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1" aria-hidden="true">
                      {Array.from({ length: def.maxLevel }).map((_, i) => (
                        <span
                          key={i}
                          className={`w-2.5 h-1.5 rounded-sm ${
                            i < level ? 'bg-amber-400' : 'bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <span
                      className={`font-mono-num text-xs font-bold shrink-0 ${
                        isMax
                          ? 'text-emerald-300'
                          : canBuy
                          ? 'text-amber-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {isMax ? 'Max' : `${cost}c`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
