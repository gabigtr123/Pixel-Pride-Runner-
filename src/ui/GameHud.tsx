import React from 'react';
import type { HudSnapshot, RenderDimension } from '../core/types.ts';

export interface ProjectedWhisper {
  id: number;
  text: string;
  xPct: number;
  yPct: number;
  alpha: number;
}

interface GameHudProps {
  hud: HudSnapshot;
  whispers: ProjectedWhisper[];
  dimension: RenderDimension;
  muted: boolean;
  showHint: boolean;
  onToggleDimension: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onTouchDash: () => void;
  onTouchSlash?: () => void;
  onTouchSlideStart: () => void;
  onTouchSlideEnd: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  whispers,
  dimension,
  muted,
  showHint,
  onToggleDimension,
  onToggleMute,
  onPause,
  onTouchDash,
  onTouchSlash,
  onTouchSlideStart,
  onTouchSlideEnd,
}) => {
  const pct = Math.round(hud.progress * 100);
  const flowPct = Math.round(hud.flow * 100);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-7">
      {/* Floating Calligraphic Flow Whispers (Alto's Odyssey style, unified 2D & 3D!) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {whispers.map((w) => (
          <div
            key={w.id}
            style={{
              left: `${w.xPct}%`,
              top: `${w.yPct}%`,
              opacity: w.alpha,
              transform: 'translate(-50%, -50%)',
            }}
            className="font-display absolute whitespace-nowrap text-lg font-medium italic tracking-[0.22em] text-[#FFF6DC] [text-shadow:0_2px_10px_rgba(6,8,18,0.95),0_0_20px_rgba(6,8,18,0.75)] sm:text-xl"
          >
            {w.text}
          </div>
        ))}
      </div>

      {/* Whisper-Quiet Top Bar */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: 3 Shield Pips + Dash/Frenzy Bar + Angled Combo Multiplier */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5" aria-label={`Shield ${hud.shieldPips} of ${hud.maxShieldPips}`}>
              {Array.from({ length: hud.maxShieldPips }).map((_, idx) => {
                const intact = idx < hud.shieldPips;
                return (
                  <svg
                    key={idx}
                    width="18"
                    height="20"
                    viewBox="0 0 24 26"
                    className={`transition duration-200 ${
                      intact
                        ? 'fill-[#7FEAE0]/90 stroke-[#D8FFF9] drop-shadow-[0_0_8px_rgba(127,234,224,0.85)]'
                        : 'fill-transparent stroke-white/30'
                    }`}
                    strokeWidth="2"
                  >
                    <path d="M12 2L4 5.5V12c0 5.5 3.4 10.4 8 12 4.6-1.6 8-6.5 8-12V5.5L12 2z" />
                  </svg>
                );
              })}
            </div>

            <div className="h-2 w-28 overflow-hidden rounded-full border border-white/20 bg-black/35 sm:w-36">
              <div
                className={`h-full transition-[width] duration-100 ${
                  hud.overdrive
                    ? 'bg-gradient-to-r from-[#FF9F1C] to-[#FFF0A8] shadow-[0_0_12px_rgba(255,210,110,0.95)]'
                    : hud.dashReady
                      ? 'bg-gradient-to-r from-[#FFBE0B] to-[#FFF4C7]'
                      : 'bg-white/30'
                }`}
                style={{ width: `${Math.max(12, flowPct)}%` }}
              />
            </div>

            {hud.comboMultiplier >= 2 && (
              <div className="ml-1 -skew-x-12 rounded border border-[#FFBE0B]/70 bg-[#FFBE0B]/20 px-2.5 py-0.5 text-xs font-bold tracking-[0.14em] text-[#FFE08A] shadow-[0_0_14px_rgba(255,190,11,0.5)] tabular-nums">
                <span className="inline-block skew-x-12">
                  COMBO ×{hud.comboMultiplier}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#FBF7F0]/85 drop-shadow-sm">
              {hud.stageName}
            </span>
            {hud.mode === 'stage' ? (
              <div className="flex items-center gap-2">
                <div className="h-[2px] w-24 overflow-hidden rounded-full bg-white/20 sm:w-32">
                  <div
                    className="h-full rounded-full bg-[#FBF7F0] transition-[width] duration-150"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-[10px] tracking-[0.14em] text-[#FBF7F0]/65 tabular-nums">
                  {pct}%
                </span>
              </div>
            ) : (
              <span className="text-xs font-medium tracking-[0.16em] text-[#FBF7F0]/85 tabular-nums">
                {hud.distance} m
              </span>
            )}
            {hud.comboPoints > 0 && (
              <span className="text-[10px] font-semibold tracking-[0.12em] text-[#FFE08A] tabular-nums">
                +{hud.comboPoints.toLocaleString()}
              </span>
            )}
          </div>
        </div>

        {/* Top-Right: Score + Shards + Live 3D/2D Toggle + Mute + Pause */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="glass-pill hidden items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#FBF7F0] tabular-nums sm:flex">
            <span className="text-[9px] uppercase tracking-[0.2em] text-[#FFE08A]/80">Score</span>
            <span>{hud.score.toLocaleString()}</span>
          </div>

          <div className="glass-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#FBF7F0] tabular-nums">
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
          className="pointer-events-auto glass-pill flex h-12 w-14 items-center justify-center rounded-full text-[10px] font-semibold uppercase tracking-[0.14em] text-[#FBF7F0]/85 sm:hidden"
        >
          Slide
        </button>

        {showHint ? (
          <div className="mx-auto hidden rounded-full bg-black/45 px-4 py-1.5 text-[10px] font-medium uppercase tracking-[0.20em] text-[#FBF7F0]/90 sm:block animate-fade-in">
            A/D Pace · Space Jump/Glide · J / Click Slash & Parry · Shift / K Dash · S Slide/Slam · Esc Pause
          </div>
        ) : (
          <div />
        )}

        <div className="pointer-events-auto flex items-center gap-2 sm:hidden">
          {onTouchSlash && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchSlash();
              }}
              className="glass-pill flex h-12 w-14 items-center justify-center rounded-full border-amber-300/60 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#FFE08A] transition"
            >
              Slash
            </button>
          )}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchDash();
            }}
            className={`glass-pill flex h-12 w-14 items-center justify-center rounded-full text-[10px] font-semibold uppercase tracking-[0.14em] transition ${
              hud.dashReady ? 'text-[#7FEAE0] border-teal-300/60' : 'text-[#FBF7F0]/40'
            }`}
          >
            Dash
          </button>
        </div>
      </div>
    </div>
  );
};
