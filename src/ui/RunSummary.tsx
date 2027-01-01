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

function getPeakRank(peakCombo: number): string {
  if (peakCombo >= 10) return 'SSS';
  if (peakCombo >= 7) return 'SS';
  if (peakCombo >= 5) return 'S';
  if (peakCombo >= 4) return 'A';
  if (peakCombo >= 3) return 'B';
  if (peakCombo >= 2) return 'C';
  return 'D';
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
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#04060E]/68 p-5 backdrop-blur-sm animate-fade-in">
      <div className="aaa-panel flex w-full max-w-lg flex-col items-center rounded-2xl px-7 py-8 text-center text-[#FBF4E4] sm:px-9">
        {/* Top Emblem */}
        <div className="flex items-center gap-2">
          <span className="h-px w-8 bg-gradient-to-r from-transparent to-[#E6BD73]/75" />
          <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#E6BD73]">
            {isPaused ? hud.stageName : isComplete ? 'Sanctum Reached' : hud.stageName}
          </p>
          <span className="h-px w-8 bg-gradient-to-l from-transparent to-[#E6BD73]/75" />
        </div>

        <h2 className="font-display mt-2 text-4xl font-semibold tracking-[0.16em] text-[#FFF8E8] uppercase">
          {isPaused ? 'Paused' : isComplete ? 'Victory' : 'Fallen'}
        </h2>

        {/* Stage Complete 3-Star Medallion Reveal */}
        {isComplete && (
          <div className="mt-5 mb-2 flex items-center gap-5">
            {[
              { n: 1, label: 'Sanctum' },
              { n: 2, label: `${hud.shardGoal} Shards` },
              { n: 3, label: 'Radiant Flow' },
            ].map((item) => {
              const earned = item.n <= hud.starsEarned;
              return (
                <div key={item.n} className="flex flex-col items-center gap-2">
                  <span
                    className={`inline-block h-4 w-4 rotate-45 border transition ${
                      earned
                        ? 'border-[#FFF6CE] bg-[#FFD369] shadow-[0_0_18px_rgba(255,211,105,0.95)]'
                        : 'border-[#E6BD73]/30 bg-[#0A0C16]'
                    }`}
                  />
                  <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#FBF4E4]/65">
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Controls Reference Grid when Paused */}
        {isPaused && (
          <div className="my-5 grid w-full grid-cols-2 gap-2.5 rounded-xl border border-[#E6BD73]/22 bg-[#090B14]/75 p-4 text-left text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#FBF4E4]/70">Move Left / Right</span>
              <span className="flex gap-1">
                <kbd className="aaa-keycap">A</kbd>
                <kbd className="aaa-keycap">D</kbd>
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#FBF4E4]/70">Jump / Double Jump</span>
              <kbd className="aaa-keycap">SPACE</kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#FBF4E4]/70">3-Hit Slash & Parry</span>
              <kbd className="aaa-keycap">J / LMB</kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#FBF4E4]/70">Shadow Dash</span>
              <kbd className="aaa-keycap">SHIFT</kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#FBF4E4]/70">Slide / Dive-Slam</span>
              <kbd className="aaa-keycap">S</kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#FBF4E4]/70">Toggle HUD Hints</span>
              <kbd className="aaa-keycap">H</kbd>
            </div>
          </div>
        )}

        {/* Combat Report Grid on Victory / Defeat */}
        {!isPaused && (
          <div className="my-6 grid w-full grid-cols-3 gap-3 rounded-xl border border-[#E6BD73]/24 bg-[#090B14]/78 p-4 sm:grid-cols-5">
            <div className="flex flex-col items-center">
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#E6BD73]/75">Score</span>
              <span className="mt-1 text-base font-bold text-[#FFE08A] tabular-nums">
                {hud.score.toLocaleString()}
              </span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#E6BD73]/75">Slain</span>
              <span className="mt-1 text-base font-semibold tabular-nums">{hud.kills}</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#E6BD73]/75">Parries</span>
              <span className="mt-1 text-base font-semibold tabular-nums">{hud.parries}</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#E6BD73]/75">Rank</span>
              <span className="font-display mt-0.5 text-xl font-bold italic text-[#FFE08A]">
                {getPeakRank(hud.peakCombo)}
              </span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#E6BD73]/75">
                {hud.mode === 'endless' && endlessBest > 0 ? 'Best' : 'Shards'}
              </span>
              <span className="mt-1 text-base font-semibold tabular-nums">
                {hud.mode === 'endless' && endlessBest > 0 ? `${endlessBest}m` : hud.shardsCollected}
              </span>
            </div>
          </div>
        )}

        {/* Action Buttons with Keyboard Shortcuts */}
        <div className="flex w-full flex-col gap-2.5">
          {isPaused && (
            <button
              type="button"
              onClick={onResume}
              className="aaa-btn-primary flex w-full items-center justify-center gap-3 rounded-lg py-3 text-xs font-extrabold uppercase tracking-[0.22em] cursor-pointer"
            >
              <span>Resume</span>
              <span className="aaa-keycap-dark">ESC</span>
            </button>
          )}

          {isComplete && nextStage && (
            <button
              type="button"
              onClick={onNextStage}
              className="aaa-btn-primary flex w-full items-center justify-center gap-3 rounded-lg py-3 text-xs font-extrabold uppercase tracking-[0.22em] cursor-pointer"
            >
              <span>Next · {nextStage.name}</span>
              <span className="aaa-keycap-dark">SPACE</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRestart}
            className={`flex w-full items-center justify-center gap-3 rounded-lg py-3 text-xs uppercase tracking-[0.22em] cursor-pointer ${
              isFallen || (isComplete && !nextStage)
                ? 'aaa-btn-primary font-extrabold'
                : 'aaa-btn-secondary font-semibold'
            }`}
          >
            <span>{isFallen ? 'Try Again' : 'Restart Stage'}</span>
            <span className={isFallen || (isComplete && !nextStage) ? 'aaa-keycap-dark' : 'aaa-keycap'}>
              R
            </span>
          </button>

          <div className="mt-1 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenWorlds}
              className="aaa-btn-secondary flex-1 rounded-lg py-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] cursor-pointer"
            >
              World Atlas
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="aaa-btn-secondary flex-1 rounded-lg py-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] cursor-pointer"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
