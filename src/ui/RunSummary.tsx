import React from 'react';
import type { HudSnapshot, StageDefinition } from '../core/types.ts';

interface RunSummaryProps {
  hud: HudSnapshot;
  nextStage: StageDefinition | null;
  endlessBest: number;
  onResume: () => void;
  onRestart: () => void;
  onNextStage: () => void;
  onOpenWorlds: () => void;
  onReturnTitle: () => void;
}

export const RunSummary: React.FC<RunSummaryProps> = ({
  hud,
  nextStage,
  endlessBest,
  onResume,
  onRestart,
  onNextStage,
  onOpenWorlds,
  onReturnTitle,
}) => {
  const isPaused = hud.phase === 'paused';
  const isComplete = hud.phase === 'complete';
  const isFallen = hud.phase === 'fallen';

  if (!isPaused && !isComplete && !isFallen) return null;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/28 p-6 animate-fade-in">
      <div className="glass-panel flex w-full max-w-md flex-col items-center rounded-3xl px-8 py-9 text-center text-[#FBF7F0] shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
        <p className="text-[10px] uppercase tracking-[0.3em] text-[#FBF7F0]/60">
          {isPaused ? hud.stageName : isComplete ? 'Sanctum Reached' : hud.stageName}
        </p>

        <h2 className="font-display mt-2 text-4xl font-normal tracking-[0.18em] uppercase">
          {isPaused ? 'Paused' : isComplete ? hud.stageName : 'Into the Mist'}
        </h2>

        <div className="my-4 h-px w-16 bg-gradient-to-r from-transparent via-white/40 to-transparent" />

        {/* Stage Complete Diamond Stars */}
        {isComplete && (
          <div className="mb-5 flex items-center gap-4">
            {[
              { n: 1, label: 'Sanctum' },
              { n: 2, label: `${hud.shardGoal} Shards` },
              { n: 3, label: 'Radiant Flow' },
            ].map((item) => {
              const earned = item.n <= hud.starsEarned;
              return (
                <div key={item.n} className="flex flex-col items-center gap-2">
                  <span
                    className={`inline-block h-3.5 w-3.5 rotate-45 border transition ${
                      earned
                        ? 'border-amber-200 bg-amber-200 shadow-[0_0_16px_rgba(255,224,138,0.85)]'
                        : 'border-white/25 bg-transparent'
                    }`}
                  />
                  <span className="text-[10px] uppercase tracking-[0.16em] text-[#FBF7F0]/60">
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Combat & Score Metrics Row */}
        {!isPaused && (
          <div className="mb-7 grid grid-cols-3 gap-x-6 gap-y-4 text-xs sm:grid-cols-5">
            <div className="flex flex-col items-center">
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#FBF7F0]/55">Score</span>
              <span className="mt-1 text-base font-medium tracking-[0.06em] text-[#FFE08A] tabular-nums">
                {hud.score.toLocaleString()}
              </span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#FBF7F0]/55">Kills</span>
              <span className="mt-1 text-base font-light tabular-nums">{hud.kills}</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#FBF7F0]/55">Parries</span>
              <span className="mt-1 text-base font-light tabular-nums">{hud.parries}</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#FBF7F0]/55">Max Combo</span>
              <span className="mt-1 text-base font-light tabular-nums">×{hud.peakCombo}</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#FBF7F0]/55">
                {hud.mode === 'endless' && endlessBest > 0 ? 'Best' : 'Shards'}
              </span>
              <span className="mt-1 text-base font-light tabular-nums">
                {hud.mode === 'endless' && endlessBest > 0 ? `${endlessBest} m` : hud.shardsCollected}
              </span>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex w-full flex-col gap-2.5">
          {isPaused && (
            <button
              type="button"
              onClick={onResume}
              className="w-full rounded-full bg-[#FBF7F0] py-3 text-xs font-semibold uppercase tracking-[0.24em] text-[#181628] transition hover:bg-white cursor-pointer"
            >
              Resume
            </button>
          )}

          {isComplete && nextStage && (
            <button
              type="button"
              onClick={onNextStage}
              className="w-full rounded-full bg-[#FBF7F0] py-3 text-xs font-semibold uppercase tracking-[0.24em] text-[#181628] transition hover:bg-white cursor-pointer"
            >
              Next · {nextStage.name}
            </button>
          )}

          <button
            type="button"
            onClick={onRestart}
            className={`w-full rounded-full py-3 text-xs uppercase tracking-[0.24em] transition cursor-pointer ${
              isFallen || (isComplete && !nextStage)
                ? 'bg-[#FBF7F0] font-semibold text-[#181628] hover:bg-white'
                : 'glass-pill font-medium text-[#FBF7F0] hover:bg-white/15'
            }`}
          >
            {isFallen ? 'Try Again' : 'Replay'}
          </button>

          <div className="mt-1 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenWorlds}
              className="glass-pill flex-1 rounded-full py-2.5 text-[11px] uppercase tracking-[0.2em] text-[#FBF7F0]/85 transition hover:bg-white/15 cursor-pointer"
            >
              Worlds
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="glass-pill flex-1 rounded-full py-2.5 text-[11px] uppercase tracking-[0.2em] text-[#FBF7F0]/85 transition hover:bg-white/15 cursor-pointer"
            >
              Title
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
