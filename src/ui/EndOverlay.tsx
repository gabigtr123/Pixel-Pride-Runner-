import React from 'react';
import type { HudSnapshot } from '../core/types.ts';

interface EndOverlayProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRespawn: () => void;
  onNewRun: () => void;
}

export const EndOverlay: React.FC<EndOverlayProps> = ({
  hud,
  onResume,
  onRespawn,
  onNewRun,
}) => {
  const isPaused = hud.phase === 'paused';
  const isVictory = hud.phase === 'victory';
  const mins = Math.floor(hud.time / 60);
  const secs = Math.floor(hud.time % 60)
    .toString()
    .padStart(2, '0');

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06040E]/75 p-4 backdrop-blur-xs">
      <div className="aaa-panel w-full max-w-md p-7 text-center text-[#FBF4E4]">
        <p
          className={`text-[10px] font-bold uppercase tracking-[0.3em] ${
            isVictory ? 'text-[#5CF2D6]' : isPaused ? 'text-[#FFE08A]' : 'text-[#FF4D6D]'
          }`}
        >
          {isVictory ? 'The Sun-King Warden Has Fallen' : isPaused ? hud.roomName : 'Vitality Depleted'}
        </p>

        <h2 className="font-display mt-2 text-4xl font-semibold uppercase tracking-[0.2em] text-[#FFF8E8]">
          {isVictory ? 'Citadel Liberated' : isPaused ? 'Paused' : 'Fallen'}
        </h2>

        <div className="mt-6 grid grid-cols-3 gap-2 border-y border-[#E6BD73]/25 py-4 text-center">
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-[#FBF4E4]/55">Time</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#FFE08A] tabular-nums">
              {mins}:{secs}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-[#FBF4E4]/55">Slain</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#FFF8E8] tabular-nums">{hud.kills}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-[#FBF4E4]/55">Parries</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#5CE6FF] tabular-nums">
              {hud.parries}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3">
          {isPaused && (
            <button
              type="button"
              onClick={onResume}
              className="aaa-btn-primary w-full py-3 text-xs font-extrabold uppercase tracking-[0.22em] cursor-pointer"
            >
              Resume Citadel
            </button>
          )}
          {hud.phase === 'dead' && (
            <button
              type="button"
              onClick={onRespawn}
              className="aaa-btn-primary w-full py-3 text-xs font-extrabold uppercase tracking-[0.22em] cursor-pointer"
            >
              Respawn at Checkpoint
            </button>
          )}
          <button
            type="button"
            onClick={onNewRun}
            className={`${isVictory ? 'aaa-btn-primary' : 'aaa-btn-secondary'} w-full py-3 text-xs font-extrabold uppercase tracking-[0.22em] cursor-pointer`}
          >
            {isVictory ? 'Play Again' : 'Restart Full Run'}
          </button>
        </div>
      </div>
    </div>
  );
};
