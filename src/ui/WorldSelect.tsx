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
  dunes: 'Rolling Slopes · Downhill Dives · Light Gates',
  sanctum: 'Elevated Viaducts · Luminous Ribbon Rails',
  observatory: 'Monolith Wall-Kicks · Starlit Chasm Chains',
};

export const WorldSelect: React.FC<WorldSelectProps> = ({
  save,
  activeWorldId,
  onPreviewWorld,
  onSelectStage,
  onStartEndless,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/28 p-4 sm:p-8 animate-fade-in">
      <div className="glass-panel flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl p-6 sm:p-8 text-[#FBF7F0] shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-5">
          <div>
            <p className="text-[10px] uppercase tracking-[0.28em] text-[#FBF7F0]/60">
              Journey Atlas
            </p>
            <h2 className="font-display mt-1 text-3xl font-normal tracking-[0.16em] uppercase sm:text-4xl">
              Three Worlds
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="glass-pill rounded-full px-4 py-2 text-[11px] uppercase tracking-[0.22em] text-[#FBF7F0]/85 transition hover:bg-white/15 cursor-pointer"
          >
            Back
          </button>
        </div>

        {/* 3 World Cards */}
        <div className="mt-6 grid gap-4 overflow-y-auto pr-1 md:grid-cols-3">
          {WORLD_ORDER.map((worldId, wIdx) => {
            const palette = WORLD_PALETTES[worldId];
            const stages = getStagesForWorld(worldId);
            const selected = worldId === activeWorldId;
            const roman = wIdx === 0 ? 'I' : wIdx === 1 ? 'II' : 'III';

            return (
              <div
                key={worldId}
                onMouseEnter={() => onPreviewWorld(worldId)}
                className={`flex flex-col overflow-hidden rounded-2xl border transition ${
                  selected
                    ? 'border-white/35 bg-white/10'
                    : 'border-white/12 bg-black/15 hover:border-white/25'
                }`}
              >
                {/* Curated Palette Sky Swatch Banner */}
                <div
                  className="relative h-28 shrink-0 p-4 flex flex-col justify-between"
                  style={{
                    background: `linear-gradient(160deg, ${palette.skyTop} 0%, ${palette.skyMid} 54%, ${palette.skyHorizon} 100%)`,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-medium uppercase tracking-[0.28em] text-white/90">
                      World {roman}
                    </span>
                    <span
                      className="h-3.5 w-3.5 rounded-full shadow-sm"
                      style={{ backgroundColor: palette.celestial }}
                    />
                  </div>
                  <div>
                    <h3 className="font-display text-xl font-medium tracking-[0.06em] text-white drop-shadow-sm whitespace-nowrap">
                      {palette.title}
                    </h3>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <p className="text-[11px] leading-relaxed text-[#FBF7F0]/65">
                    {WORLD_MECHANIC_NOTE[worldId]}
                  </p>

                  {/* 3 Authored Stages */}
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
                          className="group flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-left transition hover:border-white/30 hover:bg-white/12 cursor-pointer"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] tracking-[0.2em] text-[#FBF7F0]/50">
                                {stageNum}
                              </span>
                              <span className="text-xs font-medium tracking-[0.06em] text-[#FBF7F0]">
                                {stage.name}
                              </span>
                            </div>
                            {rec?.completed && (
                              <span className="mt-0.5 block text-[10px] text-[#FBF7F0]/50 tabular-nums">
                                Best {rec.bestShards}/{stage.shardGoal} shards
                              </span>
                            )}
                          </div>

                          {/* Minimal Diamond Star Indicators */}
                          <div className="flex items-center gap-1.5">
                            {[1, 2, 3].map((n) => (
                              <span
                                key={n}
                                className={`inline-block h-2 w-2 rotate-45 border transition ${
                                  n <= stars
                                    ? 'border-amber-200 bg-amber-200 shadow-[0_0_8px_rgba(255,224,138,0.65)]'
                                    : 'border-white/25 bg-transparent'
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

        {/* Footer: Endless & Zen Horizon Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="text-xs text-[#FBF7F0]/70">
            <span className="font-medium text-[#FBF7F0]">Endless Horizon</span>
            <span className="mx-2 text-white/30">·</span>
            <span>Dawn-to-starlight flow, or meditative Zen with zero game over</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onStartEndless(true)}
              className="glass-pill rounded-full px-4 py-2 text-[11px] font-medium uppercase tracking-[0.2em] text-[#FBF7F0] transition hover:bg-white/15 cursor-pointer"
            >
              Zen Mode
            </button>
            <button
              type="button"
              onClick={() => onStartEndless(false)}
              className="rounded-full border border-transparent bg-[#FBF7F0] px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#181628] transition hover:bg-white cursor-pointer"
            >
              Endless
              {save.endlessBestDistance > 0 && (
                <span className="ml-2 font-normal text-[#181628]/65 tabular-nums">
                  ({save.endlessBestDistance}m)
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
