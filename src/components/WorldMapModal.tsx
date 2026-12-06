import { BIOMES } from '../game/constants';
import { getOdysseyGhostKey } from '../game/ghost';
import {
  getTotalOdysseyStars,
  isStageUnlocked,
  ODYSSEY_STAGE_COUNT,
  ODYSSEY_STAGES,
  type OdysseyProgress,
} from '../game/odyssey';
import type { BossKind } from '../game/types';
import { GhostIcon, StarCoinIcon } from './PixelIcons';

const BOSS_DISPLAY_NAMES: Record<BossKind, string> = {
  beetle: 'IRON BEETLE',
  golem: 'SAND GOLEM',
  drone: 'NEON DRONE',
  wyrm: 'CRYSTAL WYRM',
  krampus: 'FROST KRAMPUS',
  kraken: 'ABYSS KRAKEN',
  automaton: 'CHRONO AUTOMATON',
  omega: 'OMEGA ECLIPSE',
};

interface WorldMapModalProps {
  open: boolean;
  progress: OdysseyProgress;
  remix: boolean;
  ghostCodes: Record<string, string>;
  onToggleRemix: (next: boolean) => void;
  onSelectStage: (stage: number, remix: boolean) => void;
  onClose: () => void;
}

export function WorldMapModal({
  open,
  progress,
  remix,
  ghostCodes,
  onToggleRemix,
  onSelectStage,
  onClose,
}: WorldMapModalProps) {
  if (!open) return null;

  const totalStars = getTotalOdysseyStars(progress);
  const maxStars = ODYSSEY_STAGE_COUNT * 3;
  const activeRemix = progress.odysseyPlusUnlocked && remix;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center modal-safe-area bg-[#0B0D1A]/80"
      role="dialog"
      aria-modal="true"
      aria-label="World Odyssey Map"
      data-testid="world-map-modal"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pixel-panel flex max-h-full w-full max-w-[520px] flex-col gap-2.5 overflow-hidden px-4 py-3.5 text-[#F6F4E8]">
        {/* Pinned Header */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-[#303A68] pb-2 shrink-0">
          <div className="min-w-0">
            <h2 className="font-pixel-display pixel-text-shadow text-xs text-[#FFE05C] sm:text-sm truncate">
              🗺️ WORLD ODYSSEY
            </h2>
            <p className="mt-1 font-pixel-ui text-[10px] text-[#98D8FF]">
              8 WORLDS · COLLECT 3 STAR COINS &amp; DEFEAT EACH BOSS
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="world-map-total-stars"
              className="inline-flex items-center gap-1 border-2 border-[#121324] bg-[#241A08] px-2 py-1 font-pixel-display text-[9px] text-[#FFE05C] whitespace-nowrap"
            >
              <StarCoinIcon className="w-3.5 h-3.5 shrink-0" />
              {totalStars}/{maxStars}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close World Map"
              className="pixel-icon-btn w-10 h-10 flex items-center justify-center font-pixel-display text-[10px] cursor-pointer shrink-0"
            >
              X
            </button>
          </div>
        </div>

        {/* Odyssey+ Remix Toggle Bar */}
        <div
          className={`flex items-center justify-between gap-2 border-2 px-2.5 py-2 shrink-0 ${
            activeRemix
              ? 'bg-[#2C1446] border-[#FF88F4]'
              : progress.odysseyPlusUnlocked
                ? 'bg-[#161E3A] border-[#4C5C96]'
                : 'bg-[#111528] border-[#283258]'
          }`}
        >
          <div className="min-w-0">
            <p
              className={`font-pixel-display text-[9px] tracking-wider ${
                activeRemix
                  ? 'text-[#FF98FF]'
                  : progress.odysseyPlusUnlocked
                    ? 'text-[#FFE05C]'
                    : 'text-[#7A88B4]'
              }`}
            >
              {progress.odysseyPlusUnlocked ? '✨ ODYSSEY+ REMIX' : '🔒 ODYSSEY+ REMIX'}
            </p>
            <p className="mt-0.5 font-pixel-ui text-[10px] text-[#C2D0F0]">
              {progress.odysseyPlusUnlocked
                ? 'Faster runs · Mid-stage Relic Drafts · +1 Boss HP'
                : 'Clear Stage 8 (Omega Eclipse) to unlock Remix mode!'}
            </p>
          </div>
          {progress.odysseyPlusUnlocked && (
            <button
              type="button"
              data-testid="toggle-odyssey-remix-btn"
              aria-pressed={activeRemix}
              onClick={() => onToggleRemix(!remix)}
              className={`px-3 py-1.5 font-pixel-display text-[9px] border-2 cursor-pointer whitespace-nowrap shrink-0 ${
                activeRemix
                  ? 'bg-[#582098] border-[#FFE05C] text-[#FFF4A8]'
                  : 'bg-[#1A2246] border-[#6B79A8] text-[#D8E2FA] hover:border-[#FFE05C]'
              }`}
            >
              {activeRemix ? 'ON' : 'OFF'}
            </button>
          )}
        </div>

        {/* Connected 8-Stage World Nodes */}
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 flex flex-col">
          {ODYSSEY_STAGES.map((stg, idx) => {
            const unlocked = isStageUnlocked(progress, stg.stage);
            const stars = Math.max(0, Math.min(3, progress.stars[idx] ?? 0));
            const biome = BIOMES[stg.biomeIndex] ?? BIOMES[0];
            const hasGhost = Boolean(ghostCodes[getOdysseyGhostKey(stg.stage)]);
            const isFinal = stg.stage === ODYSSEY_STAGE_COUNT;
            const bossLabel =
              stg.stage === 5 && stg.boss === 'drone'
                ? 'CYBER DRONE'
                : BOSS_DISPLAY_NAMES[stg.boss];

            return (
              <div key={stg.stage} className="flex flex-col items-stretch">
                {/* Connected pixel route segment */}
                {idx > 0 && (
                  <div className="flex items-center justify-center py-0.5" aria-hidden="true">
                    <span
                      className={`w-1 h-3 ${
                        unlocked ? 'bg-[#78F0A8]' : 'bg-[#2C3558]'
                      }`}
                    />
                  </div>
                )}

                <button
                  type="button"
                  disabled={!unlocked}
                  data-testid={`odyssey-stage-${stg.stage}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (unlocked) {
                      onSelectStage(stg.stage, activeRemix);
                    }
                  }}
                  className={`w-full text-left border-2 p-2.5 transition-transform duration-75 flex items-center gap-2.5 ${
                    unlocked
                      ? isFinal
                        ? 'bg-[#22123C] border-[#FF88F4] hover:border-[#FFE05C] active:translate-y-0.5 cursor-pointer'
                        : 'bg-[#172140] border-[#4C629E] hover:border-[#FFE05C] active:translate-y-0.5 cursor-pointer'
                      : 'bg-[#101426] border-[#262E4E] opacity-65 cursor-not-allowed'
                  }`}
                >
                  {/* Stage Node Crest */}
                  <div
                    className="w-11 h-11 shrink-0 border-2 border-[#121324] flex flex-col items-center justify-center shadow-[0_2px_0_#0A0C18]"
                    style={{
                      background: unlocked
                        ? `linear-gradient(180deg, ${biome.skyMid} 0%, ${biome.grassTop} 100%)`
                        : '#1A2038',
                    }}
                  >
                    <span className="font-pixel-display text-[11px] text-[#FFFFFF] pixel-text-shadow">
                      {unlocked ? stg.stage : '🔒'}
                    </span>
                    <span className="font-pixel-ui text-[8px] text-[#FFF9E8] pixel-text-shadow leading-none">
                      {stg.lengthMeters}M
                    </span>
                  </div>

                  {/* Stage Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-pixel-display text-[9px] sm:text-[10px] tracking-wider truncate ${
                          isFinal && unlocked
                            ? 'text-[#FF98FF]'
                            : unlocked
                              ? 'text-[#FFE05C]'
                              : 'text-[#8C9AC2]'
                        }`}
                      >
                        {stg.name}
                      </span>
                      {hasGhost && unlocked && (
                        <span
                          title="Personal Best Ghost Replay ready"
                          className="inline-flex items-center gap-0.5 px-1 py-0.5 bg-[#0C2C3C] border border-[#58F0FF] font-pixel-display text-[7px] text-[#78FFF0] whitespace-nowrap"
                        >
                          <GhostIcon className="w-2.5 h-2.5" />
                          PB
                        </span>
                      )}
                    </div>

                    <p className="mt-0.5 font-pixel-ui text-[10px] text-[#D4E2FF] truncate">
                      BOSS: <span className="text-[#FF8898]">{bossLabel}</span> ·{' '}
                      <span className="text-[#78F0A8]">{stg.mechanicHint}</span>
                    </p>

                    <p className="mt-0.5 font-pixel-ui text-[9px] text-[#98A8D4]">
                      {unlocked
                        ? `TARGET ${stg.targetScore.toLocaleString()} PTS${activeRemix ? ' · REMIX' : ''}`
                        : `CLEAR STAGE ${stg.stage - 1} TO UNLOCK`}
                    </p>
                  </div>

                  {/* Star Rating (★ ★ ☆) */}
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <div
                      className="flex items-center gap-0.5"
                      aria-label={`${stars} of 3 stars earned`}
                    >
                      {[0, 1, 2].map((starIdx) => (
                        <StarCoinIcon
                          key={starIdx}
                          filled={starIdx < stars}
                          className="w-3.5 h-3.5"
                        />
                      ))}
                    </div>
                    {unlocked && (
                      <span className="font-pixel-display text-[8px] text-[#78F0FF]">
                        PLAY ▶
                      </span>
                    )}
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
