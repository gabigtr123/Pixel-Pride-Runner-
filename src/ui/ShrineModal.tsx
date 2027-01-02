import React from 'react';
import { RELIC_ORDER, RELICS } from '../core/constants.ts';
import type { HudSnapshot, RelicId } from '../core/types.ts';

interface ShrineModalProps {
  hud: HudSnapshot;
  onBuyRelic: (id: RelicId) => void;
  onClose: () => void;
}

export const ShrineModal: React.FC<ShrineModalProps> = ({ hud, onBuyRelic, onClose }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06040E]/78 p-4 backdrop-blur-xs">
      <div className="aaa-panel w-full max-w-2xl p-6 text-[#FBF4E4] sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-[#E6BD73]/30 pb-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#5CF2D6]">
              Checkpoint Lit · Vitality & Flasks Restored
            </p>
            <h2 className="font-display mt-1 text-3xl font-semibold uppercase tracking-[0.18em] text-[#FFF8E8]">
              Sanctuary Relic Altar
            </h2>
          </div>
          <div className="aaa-plate flex items-center gap-2 px-3.5 py-2 text-sm font-bold text-[#FFE08A] tabular-nums">
            <span className="inline-block h-2.5 w-2.5 rotate-45 bg-[#FFE08A]" />
            <span>{hud.soulShards} Shards</span>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {RELIC_ORDER.map((id) => {
            const relic = RELICS[id];
            const owned = hud.relics.includes(id);
            const canAfford = hud.soulShards >= relic.cost;
            return (
              <div
                key={id}
                className={`flex flex-col justify-between border p-4 transition ${
                  owned
                    ? 'border-[#5CF2D6]/60 bg-[#0D2129]/80'
                    : 'border-[#E6BD73]/30 bg-[#120E21]/85'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className="font-display text-lg font-bold uppercase tracking-[0.12em]"
                      style={{ color: relic.accent }}
                    >
                      {relic.name}
                    </h3>
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FFE08A]">
                      {owned ? 'Forged' : `${relic.cost} Shards`}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#FBF4E4]/90">
                    {relic.tagline}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#FBF4E4]/70">{relic.description}</p>
                </div>

                <button
                  type="button"
                  disabled={owned || !canAfford}
                  onClick={() => onBuyRelic(id)}
                  className={`mt-4 w-full py-2 text-[11px] font-extrabold uppercase tracking-[0.2em] transition ${
                    owned
                      ? 'border border-[#5CF2D6]/40 bg-[#5CF2D6]/15 text-[#5CF2D6] cursor-default'
                      : canAfford
                        ? 'aaa-btn-primary cursor-pointer'
                        : 'border border-white/15 bg-white/5 text-white/35 cursor-not-allowed'
                  }`}
                >
                  {owned ? 'Equipped' : canAfford ? 'Forge Relic' : 'Need More Shards'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="aaa-btn-secondary flex items-center gap-2 px-6 py-2.5 text-xs font-bold uppercase tracking-[0.2em] cursor-pointer"
          >
            <span>Return to Citadel</span>
            <kbd className="aaa-keycap">ESC</kbd>
          </button>
        </div>
      </div>
    </div>
  );
};
