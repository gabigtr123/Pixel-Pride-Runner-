import React from 'react';
import type { SaveData, WorldId } from '../core/types.ts';
import { WORLD_ORDER, WORLD_PALETTES } from '../world/palettes.ts';
import { getStageById, getStagesForWorld } from '../world/stages.ts';

interface TitleOverlayProps {
  muted: boolean;
  previewWorldId: WorldId;
  save: SaveData;
  onPlayContinue: () => void;
  onOpenWorlds: () => void;
  onStartEndless: () => void;
  onSelectPreviewWorld: (worldId: WorldId) => void;
  onToggleMute: () => void;
}

const WORLD_THUMB_GRADIENTS: Record<WorldId, string> = {
  dunes: 'radial-gradient(circle at 68% 42%, #ffbe6b 0%, #e07a47 32%, #6e2c44 68%, #1e132d 100%)',
  sanctum: 'radial-gradient(circle at 68% 36%, #7be8d8 0%, #2b6175 38%, #12263d 72%, #0b1526 100%)',
  observatory: 'radial-gradient(circle at 68% 34%, #ff70c8 0%, #5e2775 38%, #1e1440 72%, #070612 100%)',
};

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  muted,
  previewWorldId,
  save,
  onPlayContinue,
  onOpenWorlds,
  onStartEndless,
  onSelectPreviewWorld,
  onToggleMute,
}) => {
  const continueStage = getStageById(save.lastStageId);
  const playStage =
    continueStage.worldId === previewWorldId
      ? continueStage
      : getStagesForWorld(previewWorldId)[0];
  const world = WORLD_PALETTES[previewWorldId];

  const totalStars = Object.values(save.stages).reduce((acc, rec) => acc + (rec?.stars ?? 0), 0);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8">
      {/* Subtle top & bottom framing scrims so AAA typography pops over any sky */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-60 bg-gradient-to-b from-[#060812]/72 via-[#060812]/28 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 -z-10 h-56 bg-gradient-to-t from-[#060812]/82 via-[#060812]/36 to-transparent"
      />

      {/* Top Bar: Realm Crest + Total Stars + Audio */}
      <div className="flex items-center justify-between gap-4 animate-fade-in">
        <div className="aaa-plate flex items-center gap-3 rounded-lg px-3.5 py-2">
          <span className="inline-block h-2 w-2 rotate-45 bg-[#FFE08A] shadow-[0_0_8px_rgba(255,224,138,0.85)]" />
          <div className="flex flex-col">
            <span className="text-[9px] font-semibold uppercase tracking-[0.26em] text-[#E6BD73]/80">
              Active Realm
            </span>
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#FFF8E8]">
              {world.title}
            </span>
          </div>
          {totalStars > 0 && (
            <div className="ml-2 flex items-center gap-1.5 border-l border-[#E6BD73]/25 pl-3 text-xs font-semibold text-[#FFE08A] tabular-nums">
              <span className="inline-block h-2 w-2 rotate-45 bg-[#FFE08A]" />
              <span>{totalStars}</span>
              <span className="text-[10px] text-[#FBF4E4]/50">/ 27</span>
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute ambient audio' : 'Mute ambient audio'}
            className="aaa-plate flex h-10 w-10 items-center justify-center rounded-lg text-[#FCE7B6] transition hover:border-[#FFE08A]/70 hover:text-white cursor-pointer"
          >
            {muted ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Center-Top Ornate Title Crest & Engraved Wordmark */}
      <div className="mb-auto mt-2 flex flex-col items-center text-center sm:mt-4 animate-fade-in">
        {/* Engraved Sunblade Emblem */}
        <svg
          width="74"
          height="22"
          viewBox="0 0 74 22"
          fill="none"
          aria-hidden="true"
          className="mb-1.5 drop-shadow-[0_2px_12px_rgba(255,204,102,0.55)]"
        >
          <path d="M2 11H26L37 3L48 11H72" stroke="#F4CE7C" strokeWidth="1.2" strokeOpacity="0.85" />
          <path d="M37 3L43 11L37 19L31 11L37 3Z" fill="#FFE6A3" fillOpacity="0.92" />
          <circle cx="24" cy="11" r="1.8" fill="#F4CE7C" />
          <circle cx="50" cy="11" r="1.8" fill="#F4CE7C" />
        </svg>

        <h1 className="font-display pl-[0.34em] text-6xl font-semibold tracking-[0.34em] text-transparent bg-clip-text bg-gradient-to-b from-[#FFFDF5] via-[#FCE6B2] to-[#CFA052] drop-shadow-[0_6px_26px_rgba(5,7,16,0.92)] sm:text-8xl">
          STRIDE
        </h1>

        <div className="mt-2 flex items-center gap-3">
          <span className="h-px w-14 bg-gradient-to-r from-transparent to-[#E6BD73]/80" />
          <p className="text-[11px] font-semibold tracking-[0.28em] text-[#FFF3D6] uppercase [text-shadow:0_2px_10px_rgba(5,7,16,0.95)]">
            {world.subtitle}
          </p>
          <span className="h-px w-14 bg-gradient-to-l from-transparent to-[#E6BD73]/80" />
        </div>
      </div>

      {/* Bottom AAA Command Dock: Primary Play + World Atlas + Endless + Illustrated Realm Switcher */}
      <div className="flex flex-col items-center gap-4 pb-1 animate-fade-in">
        {/* Main Action Row */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onPlayContinue}
            className="aaa-btn-primary group flex items-center gap-3.5 rounded-lg px-7 py-3.5 text-xs font-extrabold uppercase tracking-[0.22em] cursor-pointer"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <polygon points="5,3 20,12 5,21" />
            </svg>
            <span>Play · {playStage.name}</span>
            <span className="aaa-keycap-dark hidden sm:inline-flex">ENTER</span>
          </button>

          <button
            type="button"
            onClick={onOpenWorlds}
            className="aaa-btn-secondary flex items-center gap-2.5 rounded-lg px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.2em] cursor-pointer"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
              <polygon points="12 2 19 8.5 19 15.5 12 22 5 15.5 5 8.5 12 2" />
            </svg>
            <span>World Atlas</span>
          </button>

          <button
            type="button"
            onClick={onStartEndless}
            className="aaa-btn-secondary flex items-center gap-2.5 rounded-lg px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.2em] cursor-pointer"
          >
            <span>Endless</span>
            {save.endlessBestDistance > 0 && (
              <span className="rounded bg-[#FFE08A]/15 px-1.5 py-0.5 text-[10px] font-bold tracking-[0.08em] text-[#FFE08A] tabular-nums">
                {save.endlessBestDistance}m
              </span>
            )}
          </button>
        </div>

        {/* Illustrated Realm Preview Strip + Compact Keycap Legend */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3">
          {WORLD_ORDER.map((wId, idx) => {
            const active = wId === previewWorldId;
            const wp = WORLD_PALETTES[wId];
            const wStages = getStagesForWorld(wId);
            const earned = wStages.reduce((sum, st) => sum + (save.stages[st.id]?.stars ?? 0), 0);
            const numeral = idx === 0 ? 'I' : idx === 1 ? 'II' : 'III';
            return (
              <button
                key={wId}
                type="button"
                onClick={() => onSelectPreviewWorld(wId)}
                className={`group relative flex items-center gap-2.5 overflow-hidden rounded-lg border px-2.5 py-1.5 text-left transition cursor-pointer ${
                  active
                    ? 'border-[#FFE08A]/85 bg-[#121526]/92 shadow-[0_0_20px_rgba(255,210,110,0.32)]'
                    : 'border-[#E6BD73]/25 bg-[#0A0C16]/72 opacity-80 hover:border-[#E6BD73]/55 hover:opacity-100'
                }`}
              >
                <div
                  aria-hidden="true"
                  className="h-8 w-14 shrink-0 rounded bg-cover bg-center border border-white/15"
                  style={{
                    backgroundImage: WORLD_THUMB_GRADIENTS[wId],
                  }}
                />
                <div className="pr-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#E6BD73]">
                      {numeral}
                    </span>
                    <span className="text-[11px] font-semibold tracking-[0.06em] text-[#FFF6E5]">
                      {wp.title}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 text-[9px] text-[#FBF4E4]/60 tabular-nums">
                    <span className="inline-block h-1.5 w-1.5 rotate-45 bg-[#FFE08A]" />
                    <span>{earned} / 9 Stars</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Clean Desktop Control Legend */}
        <div className="hidden items-center gap-4 text-[10px] font-medium uppercase tracking-[0.16em] text-[#FBF4E4]/80 sm:flex">
          <span className="flex items-center gap-1.5">
            <kbd className="aaa-keycap">A</kbd>
            <kbd className="aaa-keycap">D</kbd>
            <span>Move</span>
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="aaa-keycap">SPACE</kbd>
            <span>Jump / Glide</span>
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="aaa-keycap">J</kbd>
            <span className="text-[#FBF4E4]/45">/</span>
            <kbd className="aaa-keycap">CLICK</kbd>
            <span>Slash & Parry</span>
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="aaa-keycap">SHIFT</kbd>
            <span>Dash</span>
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="aaa-keycap">S</kbd>
            <span>Slide / Slam</span>
          </span>
        </div>
      </div>
    </div>
  );
};
