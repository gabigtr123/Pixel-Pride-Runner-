import React from 'react';
import type { RenderDimension, SaveData, WorldId } from '../core/types.ts';
import { WORLD_ORDER, WORLD_PALETTES } from '../world/palettes.ts';
import { getStageById, getStagesForWorld } from '../world/stages.ts';

interface TitleOverlayProps {
  dimension: RenderDimension;
  muted: boolean;
  previewWorldId: WorldId;
  save: SaveData;
  onPlayContinue: () => void;
  onOpenWorlds: () => void;
  onStartEndless: () => void;
  onSelectPreviewWorld: (worldId: WorldId) => void;
  onToggleDimension: () => void;
  onToggleMute: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  dimension,
  muted,
  previewWorldId,
  save,
  onPlayContinue,
  onOpenWorlds,
  onStartEndless,
  onSelectPreviewWorld,
  onToggleDimension,
  onToggleMute,
}) => {
  const continueStage = getStageById(save.lastStageId);
  const playStage =
    continueStage.worldId === previewWorldId
      ? continueStage
      : getStagesForWorld(previewWorldId)[0];
  const world = WORLD_PALETTES[previewWorldId];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
      {/* Subtle atmospheric top scrim so title typography stays crisp over any horizon */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-64 bg-gradient-to-b from-[#070914]/55 via-[#070914]/22 to-transparent"
      />
      {/* Top Bar: Minimal World Caption & Dimension / Audio Toggles */}
      <div className="flex items-center justify-between animate-fade-in">
        <div className="flex items-center gap-3">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-100/85" />
          <span className="text-[11px] uppercase tracking-[0.28em] text-[#FBF7F0]/90 [text-shadow:0_1px_8px_rgba(6,8,18,0.85)]">
            {world.title}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleDimension}
            aria-label="Switch between 2D and 3D view"
            className="glass-pill flex items-center gap-1 rounded-full p-1 text-[11px] font-medium tracking-[0.2em] text-[#FBF7F0] transition hover:border-white/35 cursor-pointer"
          >
            <span
              className={`rounded-full px-3 py-1 transition ${
                dimension === '2d'
                  ? 'bg-[#FBF7F0] text-[#171626]'
                  : 'text-[#FBF7F0]/70 hover:text-[#FBF7F0]'
              }`}
            >
              2D
            </span>
            <span
              className={`rounded-full px-3 py-1 transition ${
                dimension === '3d'
                  ? 'bg-[#FBF7F0] text-[#171626]'
                  : 'text-[#FBF7F0]/70 hover:text-[#FBF7F0]'
              }`}
            >
              3D
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute ambient audio' : 'Mute ambient audio'}
            className="glass-pill flex h-9 w-9 items-center justify-center rounded-full text-[#FBF7F0]/85 transition hover:border-white/35 hover:text-white cursor-pointer"
          >
            {muted ? (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Center-Top Floating Wordmark (Leaves lower horizon & runner completely unobstructed!) */}
      <div className="mb-auto mt-3 flex flex-col items-center text-center sm:mt-5 animate-fade-in">
        <h1 className="font-display pl-[0.38em] text-6xl font-normal tracking-[0.38em] text-[#FBF7F0] [text-shadow:0_4px_24px_rgba(6,8,18,0.88),0_1px_8px_rgba(6,8,18,0.95)] sm:text-8xl">
          STRIDE
        </h1>
        <div className="mt-3 h-px w-24 bg-gradient-to-r from-transparent via-[#FBF7F0]/75 to-transparent" />
        <p className="mt-3 text-xs font-medium tracking-[0.26em] text-[#FBF7F0]/92 uppercase [text-shadow:0_2px_12px_rgba(6,8,18,0.95),0_1px_4px_rgba(6,8,18,0.95)]">
          {world.subtitle}
        </p>
      </div>

      {/* Bottom Action Bar & World Horizon Preview Dots */}
      <div className="flex flex-col items-center gap-5 pb-2 animate-fade-in">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onPlayContinue}
            className="group flex items-center gap-3 rounded-full bg-[#FBF7F0] px-8 py-3 text-xs font-semibold uppercase tracking-[0.24em] text-[#181628] shadow-[0_12px_36px_rgba(0,0,0,0.28)] transition duration-200 hover:scale-[1.03] hover:bg-white cursor-pointer"
          >
            <span>Play</span>
            <span className="text-[10px] font-normal tracking-[0.14em] text-[#181628]/60">
              · {playStage.name}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenWorlds}
            className="glass-pill rounded-full px-6 py-3 text-xs font-medium uppercase tracking-[0.22em] text-[#FBF7F0] transition hover:bg-white/15 hover:border-white/35 cursor-pointer"
          >
            Worlds
          </button>

          <button
            type="button"
            onClick={onStartEndless}
            className="glass-pill rounded-full px-6 py-3 text-xs font-medium uppercase tracking-[0.22em] text-[#FBF7F0] transition hover:bg-white/15 hover:border-white/35 cursor-pointer"
          >
            Endless
            {save.endlessBestDistance > 0 && (
              <span className="ml-2 text-[10px] tracking-[0.1em] text-[#FBF7F0]/65 tabular-nums">
                {save.endlessBestDistance}m
              </span>
            )}
          </button>
        </div>

        {/* Quiet World Backdrop Switcher */}
        <div className="pointer-events-auto flex items-center gap-4">
          {WORLD_ORDER.map((wId, idx) => {
            const active = wId === previewWorldId;
            const numeral = idx === 0 ? 'I' : idx === 1 ? 'II' : 'III';
            return (
              <button
                key={wId}
                type="button"
                onClick={() => onSelectPreviewWorld(wId)}
                className={`flex items-center gap-2 text-[10px] tracking-[0.24em] uppercase transition cursor-pointer ${
                  active ? 'text-[#FBF7F0]' : 'text-[#FBF7F0]/45 hover:text-[#FBF7F0]/80'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full transition ${
                    active ? 'bg-[#FBF7F0] scale-125' : 'bg-[#FBF7F0]/40'
                  }`}
                />
                <span>{numeral}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
