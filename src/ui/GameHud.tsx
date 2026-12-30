import React from 'react';
import type { HudSnapshot, RenderDimension } from '../core/types.ts';

interface GameHudProps {
  hud: HudSnapshot;
  dimension: RenderDimension;
  muted: boolean;
  showHint: boolean;
  onToggleDimension: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onTouchDash: () => void;
  onTouchSlideStart: () => void;
  onTouchSlideEnd: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  dimension,
  muted,
  showHint,
  onToggleDimension,
  onToggleMute,
  onPause,
  onTouchDash,
  onTouchSlideStart,
  onTouchSlideEnd,
}) => {
  const pct = Math.round(hud.progress * 100);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-7">
      {/* Whisper-Quiet Top Bar */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Stage Progress Ribbon or Endless Distance */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5">
            <span
              className={`inline-block h-2 w-2 rotate-45 transition duration-300 ${
                hud.dashReady
                  ? 'bg-[#FFF4C7] shadow-[0_0_8px_rgba(255,244,199,0.9)]'
                  : 'bg-white/25'
              }`}
              title="Light Dash ready"
            />
            <span className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#FBF7F0]/90 drop-shadow-sm">
              {hud.stageName}
            </span>
          </div>

          {hud.mode === 'stage' ? (
            <div className="flex items-center gap-2.5">
              <div className="h-[2px] w-32 overflow-hidden rounded-full bg-white/20 sm:w-44">
                <div
                  className="h-full rounded-full bg-[#FBF7F0] transition-[width] duration-150"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="text-[10px] tracking-[0.16em] text-[#FBF7F0]/65 tabular-nums">
                {pct}%
              </span>
            </div>
          ) : (
            <span className="text-lg font-light tracking-[0.14em] text-[#FBF7F0] tabular-nums drop-shadow-sm">
              {hud.distance} m
            </span>
          )}
        </div>

        {/* Top-Right: Shards + Live 2D/3D Toggle + Mute + Pause */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="glass-pill flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-[#FBF7F0] tabular-nums">
            <span className="inline-block h-2 w-2 rotate-45 bg-[#FFE08A]" />
            <span>{hud.shardsCollected}</span>
            {hud.mode === 'stage' && hud.shardGoal > 0 && (
              <span className="text-[10px] text-[#FBF7F0]/55">/ {hud.shardGoal}</span>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleDimension}
            aria-label="Toggle 2D or 3D view"
            className="glass-pill rounded-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#FBF7F0] transition hover:bg-white/15 cursor-pointer"
          >
            {dimension.toUpperCase()}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute' : 'Mute'}
            className="glass-pill flex h-8 w-8 items-center justify-center rounded-full text-[#FBF7F0]/85 transition hover:bg-white/15 cursor-pointer"
          >
            {muted ? (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            )}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause run"
            className="glass-pill flex h-8 w-8 items-center justify-center rounded-full text-[#FBF7F0]/85 transition hover:bg-white/15 cursor-pointer"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom: Subtle fading control whisper & unobtrusive mobile touch pills */}
      <div className="flex items-end justify-between">
        {/* Touch-only subtle Dive/Slide pill on mobile/coarse pointers */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onTouchSlideStart();
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onTouchSlideEnd();
          }}
          onPointerCancel={onTouchSlideEnd}
          onPointerLeave={onTouchSlideEnd}
          className="pointer-events-auto glass-pill flex h-12 w-12 items-center justify-center rounded-full text-[10px] uppercase tracking-[0.15em] text-[#FBF7F0]/75 sm:hidden"
        >
          Dive
        </button>

        {showHint ? (
          <div className="mx-auto hidden rounded-full px-4 py-1.5 text-[10px] uppercase tracking-[0.24em] text-[#FBF7F0]/75 sm:block animate-fade-in">
            Space Jump / Hold Glide · Down Slide / Dive · Shift Light Dash
          </div>
        ) : (
          <div />
        )}

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onTouchDash();
          }}
          className={`pointer-events-auto glass-pill flex h-12 w-12 items-center justify-center rounded-full text-[10px] uppercase tracking-[0.15em] transition sm:hidden ${
            hud.dashReady ? 'text-[#FFF4C7] border-amber-200/40' : 'text-[#FBF7F0]/40'
          }`}
        >
          Dash
        </button>
      </div>
    </div>
  );
};
