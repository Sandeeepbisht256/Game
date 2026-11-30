import React from 'react';
import { ArrowRight, Play, RotateCcw } from 'lucide-react';
import type { GamePhase, HudSnapshot } from '../types/game';

interface GameModalProps {
  phase: GamePhase;
  hud: HudSnapshot;
  onResume: () => void;
  onNextShift: () => void;
  onReplayShift: () => void;
  onRestartAll: () => void;
}

export const GameModal: React.FC<GameModalProps> = ({
  phase,
  hud,
  onResume,
  onNextShift,
  onReplayShift,
  onRestartAll,
}) => {
  if (phase !== 'paused' && phase !== 'shift_complete' && phase !== 'victory') {
    return null;
  }

  const isPaused = phase === 'paused';
  const isVictory = phase === 'victory';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0b131f]/75">
      <div className="w-full max-w-md bg-[#132032] border border-white/15 rounded-2xl p-6 shadow-2xl text-slate-100">
        <div className="text-xs font-medium text-amber-300">
          {isPaused
            ? 'Shift Paused'
            : isVictory
            ? 'All Village Shifts Complete'
            : `Shift ${hud.shiftIndex + 1} Complete`}
        </div>
        <h2 className="font-display text-2xl md:text-3xl font-bold text-white mt-1">
          {isPaused ? hud.shiftName : isVictory ? 'Winter Roads Clear' : `${hud.shiftName} Cleared`}
        </h2>
        <p className="text-sm text-slate-300 mt-1.5">
          {isPaused
            ? 'Take a warm cocoa break, or jump right back in.'
            : isVictory
            ? 'Every lane, plaza, and alpine switchback is safe for morning deliveries.'
            : 'Nice plowing! Your Frost Coins and truck upgrades carry over to the next neighborhood.'}
        </p>

        {/* Summary Metrics Grid */}
        <div className="grid grid-cols-2 gap-3 mt-5 pt-5 border-t border-white/10">
          <div className="bg-[#0e1826] rounded-xl p-3 border border-white/5">
            <div className="text-xs text-slate-400">Road Cleared</div>
            <div className="font-mono-num text-xl font-bold text-white mt-0.5">
              {hud.clearPercent}%
            </div>
          </div>
          <div className="bg-[#0e1826] rounded-xl p-3 border border-white/5">
            <div className="text-xs text-slate-400">Driveways</div>
            <div className="font-mono-num text-xl font-bold text-emerald-300 mt-0.5">
              {hud.drivewaysCleared} / {hud.drivewaysTotal}
            </div>
          </div>
          <div className="bg-[#0e1826] rounded-xl p-3 border border-white/5">
            <div className="text-xs text-slate-400">Peak Combo</div>
            <div className="font-mono-num text-xl font-bold text-sky-300 mt-0.5">
              x{hud.maxComboReached}
            </div>
          </div>
          <div className="bg-[#0e1826] rounded-xl p-3 border border-white/5">
            <div className="text-xs text-slate-400">Frost Coins</div>
            <div className="font-mono-num text-xl font-bold text-amber-300 mt-0.5">
              {hud.coins}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          {isPaused && (
            <button
              type="button"
              onClick={onResume}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              <span>Resume Plowing</span>
            </button>
          )}

          {phase === 'shift_complete' && (
            <button
              type="button"
              onClick={onNextShift}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold transition-colors cursor-pointer"
            >
              <span>Next Neighborhood</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {isVictory && (
            <button
              type="button"
              onClick={onRestartAll}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          )}

          {!isVictory && (
            <button
              type="button"
              onClick={onReplayShift}
              className="w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1b2c44] hover:bg-[#233a58] text-slate-100 text-sm font-semibold border border-white/10 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restart Shift</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
