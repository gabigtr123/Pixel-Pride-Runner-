import React from 'react';
import type { SaveData, StageDefinition, WorldId } from '../core/types.ts';
import { WORLD_ORDER, WORLD_PALETTES } from '../world/palettes.ts';
import { getStagesForWorld } from '../world/stages.ts';

interface WorldSelectProps {
  save: SaveData;
  activeWorldId: WorldId;
  onPreviewWorld: (worldId: WorldId) => void;
  onSelectStage: (stage: StageDefinition) => void;
  onStartEndless: (zenMode: boolean) => void;
  onClose: () => void;
}

const WORLD_MECHANIC_NOTE: Record<WorldId, string> = {
  dunes: 'Sunlit Canyons · Rolling Boulders · Sentinel Drones',
  sanctum: 'Coastal Waterfalls · Grind Rails · Winged Guardians',
  observatory: 'Aurora Chasms · Wall-Kick Monoliths · Astral Golems',
};

const WORLD_BANNER_GRADIENTS: Record<WorldId, string> = {
  dunes: 'radial-gradient(circle at 68% 42%, #ffbe6b 0%, #e07a47 26%, #6e2c44 62%, #1e132d 100%)',
  sanctum: 'radial-gradient(circle at 68% 36%, #7be8d8 0%, #2b6175 34%, #12263d 68%, #0b1526 100%)',
  observatory: 'radial-gradient(circle at 68% 34%, #ff70c8 0%, #5e2775 36%, #1e1440 70%, #070612 100%)',
};

export const WorldSelect: React.FC<WorldSelectProps> = ({
  save,
  activeWorldId,
  onPreviewWorld,
  onSelectStage,
  onStartEndless,
  onClose,
}) => {
  const totalStars = Object.values(save.stages).reduce((acc, rec) => acc + (rec?.stars ?? 0), 0);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#04060E]/68 p-4 backdrop-blur-sm sm:p-8 animate-fade-in">
      <div className="aaa-panel flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl p-6 text-[#FBF4E4] sm:p-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6BD73]/25 pb-5">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-block h-2 w-2 rotate-45 bg-[#FFE08A]" />
              <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#E6BD73]">
                World Atlas · 9 Handcrafted Realms
              </p>
            </div>
            <h2 className="font-display mt-1 text-3xl font-semibold tracking-[0.16em] text-[#FFF8E8] uppercase sm:text-4xl">
              Choose Your Path
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="aaa-plate hidden items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold text-[#FFE08A] tabular-nums sm:flex">
              <span className="inline-block h-2.5 w-2.5 rotate-45 bg-[#FFE08A] shadow-[0_0_8px_rgba(255,224,138,0.8)]" />
              <span>{totalStars} / 27 Stars</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="aaa-btn-secondary flex items-center gap-2 rounded-lg px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.2em] cursor-pointer"
            >
              <span>Back</span>
              <kbd className="aaa-keycap">ESC</kbd>
            </button>
          </div>
        </div>

        {/* 3 Illustrated World Cards */}
        <div className="mt-6 grid gap-5 overflow-y-auto pr-1 md:grid-cols-3">
          {WORLD_ORDER.map((worldId, wIdx) => {
            const palette = WORLD_PALETTES[worldId];
            const stages = getStagesForWorld(worldId);
            const selected = worldId === activeWorldId;
            const roman = wIdx === 0 ? 'I' : wIdx === 1 ? 'II' : 'III';
            const worldStars = stages.reduce((sum, st) => sum + (save.stages[st.id]?.stars ?? 0), 0);

            return (
              <div
                key={worldId}
                onMouseEnter={() => onPreviewWorld(worldId)}
                className={`flex flex-col overflow-hidden rounded-xl border transition duration-200 ${
                  selected
                    ? 'border-[#FFE08A]/70 bg-[#14182B]/90 shadow-[0_12px_36px_rgba(0,0,0,0.5),0_0_24px_rgba(235,180,82,0.16)]'
                    : 'border-[#E6BD73]/24 bg-[#0D101E]/85 hover:border-[#E6BD73]/55'
                }`}
              >
                {/* Real Painted World Panorama Banner */}
                <div className="group/banner relative h-36 shrink-0 overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="h-full w-full bg-cover bg-center transition-transform duration-500 group-hover/banner:scale-105"
                    style={{
                      backgroundImage: WORLD_BANNER_GRADIENTS[worldId],
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E1B] via-[#0B0E1B]/35 to-black/25" />
                  <div className="absolute inset-x-3.5 top-3 flex items-center justify-between">
                    <span className="rounded bg-[#0A0C16]/75 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.24em] text-[#FFE08A] border border-[#E6BD73]/35">
                      Realm {roman}
                    </span>
                    <span className="rounded bg-[#0A0C16]/75 px-2 py-0.5 text-[10px] font-semibold text-[#FFF4DC] tabular-nums border border-white/15">
                      ★ {worldStars}/9
                    </span>
                  </div>
                  <div className="absolute inset-x-4 bottom-3">
                    <h3 className="font-display text-2xl font-semibold tracking-[0.08em] text-[#FFF8E8] drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                      {palette.title}
                    </h3>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <p className="text-[11px] font-medium leading-relaxed text-[#E9DFC8]/75">
                    {WORLD_MECHANIC_NOTE[worldId]}
                  </p>

                  {/* 3 Handcrafted Stage Rows */}
                  <div className="mt-4 flex flex-col gap-2">
                    {stages.map((stage) => {
                      const rec = save.stages[stage.id];
                      const stars = rec?.stars ?? 0;
                      const stageNum = stage.stageNumber === 1 ? 'I' : stage.stageNumber === 2 ? 'II' : 'III';

                      return (
                        <button
                          key={stage.id}
                          type="button"
                          onClick={() => onSelectStage(stage)}
                          className="group flex items-center justify-between rounded-lg border border-[#E6BD73]/22 bg-[#161B2E]/80 px-3.5 py-2.5 text-left transition hover:border-[#FFE08A]/70 hover:bg-[#1F2540] cursor-pointer"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-display text-xs font-bold tracking-[0.18em] text-[#E6BD73]">
                                {stageNum}
                              </span>
                              <span className="text-xs font-semibold tracking-[0.05em] text-[#FFF8E8] group-hover:text-[#FFE7A6]">
                                {stage.name}
                              </span>
                            </div>
                            <span className="mt-0.5 block text-[10px] text-[#FBF4E4]/55 tabular-nums">
                              {rec?.completed
                                ? `Cleared · Best ${rec.bestShards}/${stage.shardGoal} Shards`
                                : `${stage.enemies.length} Encounters · ${stage.shardGoal} Shards`}
                            </span>
                          </div>

                          {/* Sculpted Diamond Star Medallions */}
                          <div className="flex items-center gap-1.5">
                            {[1, 2, 3].map((n) => (
                              <span
                                key={n}
                                className={`inline-block h-2.5 w-2.5 rotate-45 border transition ${
                                  n <= stars
                                    ? 'border-[#FFF3C2] bg-[#FFD369] shadow-[0_0_8px_rgba(255,211,105,0.85)]'
                                    : 'border-[#E6BD73]/35 bg-[#090B14]/70'
                                }`}
                              />
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer: Endless & Zen Horizon Launch Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6BD73]/25 pt-4">
          <div className="text-xs text-[#FBF4E4]/75">
            <span className="font-semibold uppercase tracking-[0.14em] text-[#FFE08A]">
              Endless Horizon
            </span>
            <span className="mx-2 text-[#E6BD73]/40">·</span>
            <span>Infinite combat gauntlet across shifting skies, or serene Zen Mode</span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onStartEndless(true)}
              className="aaa-btn-secondary rounded-lg px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] cursor-pointer"
            >
              Zen Mode
            </button>
            <button
              type="button"
              onClick={() => onStartEndless(false)}
              className="aaa-btn-primary rounded-lg px-5 py-2 text-[11px] font-extrabold uppercase tracking-[0.2em] cursor-pointer"
            >
              Endless
              {save.endlessBestDistance > 0 && (
                <span className="ml-2 font-bold opacity-75 tabular-nums">
                  {save.endlessBestDistance}m
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
