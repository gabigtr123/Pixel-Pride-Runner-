import { useState } from 'react';
import {
  ACHIEVEMENTS_CATALOG,
  type AchievementsStorageState,
} from '../game/achievements';

interface TrophyModalProps {
  achievements: AchievementsStorageState;
  coinsBank: number;
  odysseyStars?: number;
  onClaim: (id: string) => void;
  onClose: () => void;
}

type TrophyTab = 'trophies' | 'stats';

export function TrophyModal({
  achievements,
  coinsBank,
  odysseyStars,
  onClaim,
  onClose,
}: TrophyModalProps) {
  const [tab, setTab] = useState<TrophyTab>('trophies');
  const unlockedSet = new Set(achievements.unlockedIds);
  const claimedSet = new Set(achievements.claimedIds);
  const unlockedCount = achievements.unlockedIds.length;
  const unclaimedCount = achievements.unlockedIds.filter((id) => !claimedSet.has(id)).length;
  const s = achievements.stats;
  const displayOdysseyStars = Math.max(s.bestOdysseyStars ?? 0, odysseyStars ?? 0);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center modal-safe-area bg-[#0B0D1A]/75"
      role="dialog"
      aria-modal="true"
      aria-label="Trophy Room"
      data-testid="trophy-modal"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pixel-panel flex max-h-full w-full max-w-[460px] flex-col gap-2.5 overflow-hidden px-4 py-3.5 text-[#F6F4E8]">
        {/* Pinned Header */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-[#303A68] pb-2 shrink-0">
          <div className="min-w-0">
            <h2 className="font-pixel-display pixel-text-shadow text-xs text-[#FFE05C] sm:text-sm truncate">
              🏆 TROPHY ROOM
            </h2>
            <p className="mt-1 font-pixel-ui text-[10px] text-[#98D8FF]">
              {unlockedCount}/{ACHIEVEMENTS_CATALOG.length} UNLOCKED
              {unclaimedCount > 0 ? ` • ${unclaimedCount} READY!` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="border-2 border-[#121324] bg-[#241A08] px-2 py-1 font-pixel-display text-[9px] text-[#FFE05C] whitespace-nowrap">
              ● {coinsBank.toLocaleString()} C
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Trophy Room"
              className="pixel-icon-btn w-10 h-10 flex items-center justify-center font-pixel-display text-[10px] cursor-pointer shrink-0"
            >
              X
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1.5 shrink-0" role="tablist" aria-label="Trophy Room tabs">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'trophies'}
            onClick={() => setTab('trophies')}
            className={`py-2 px-2 font-pixel-display text-[8px] sm:text-[9px] border-2 cursor-pointer ${
              tab === 'trophies'
                ? 'bg-[#293568] border-[#FFE05C] text-[#FFF4A8]'
                : 'bg-[#141830] border-[#3A467A] text-[#B4C2E8]'
            }`}
          >
            TROPHIES ({unlockedCount}/{ACHIEVEMENTS_CATALOG.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'stats'}
            onClick={() => setTab('stats')}
            className={`py-2 px-2 font-pixel-display text-[8px] sm:text-[9px] border-2 cursor-pointer ${
              tab === 'stats'
                ? 'bg-[#293568] border-[#FFE05C] text-[#FFF4A8]'
                : 'bg-[#141830] border-[#3A467A] text-[#B4C2E8]'
            }`}
          >
            CAREER STATS
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto pr-1">
          {tab === 'trophies' ? (
            ACHIEVEMENTS_CATALOG.map((ach) => {
              const unlocked = unlockedSet.has(ach.id);
              const claimed = claimedSet.has(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`flex items-center justify-between gap-2 border-2 border-[#121324] px-2.5 py-2 ${
                    unlocked ? 'bg-[#1D2B4C]' : 'bg-[#12172B]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className={`text-base leading-none ${unlocked ? '' : 'opacity-65'}`}>
                      {ach.icon}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`truncate font-pixel-display text-[9px] ${
                          unlocked ? 'text-[#FFE05C]' : 'text-[#A2B0D8]'
                        }`}
                      >
                        {ach.title}
                      </p>
                      <p className="mt-0.5 font-pixel-ui text-[10px] leading-relaxed text-[#C2D0F0]">
                        {ach.desc}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    {claimed ? (
                      <span className="border-2 border-[#121324] bg-[#163826] px-2 py-1 font-pixel-display text-[8px] text-[#78F0A8] whitespace-nowrap">
                        ✓ CLAIMED
                      </span>
                    ) : unlocked ? (
                      <button
                        type="button"
                        onClick={() => onClaim(ach.id)}
                        className="pixel-btn-primary px-2.5 py-1.5 font-pixel-display text-[9px] cursor-pointer whitespace-nowrap"
                      >
                        +{ach.rewardCoins} C
                      </button>
                    ) : (
                      <span className="border-2 border-[#121324] bg-[#1A2038] px-2 py-1 font-pixel-display text-[8px] text-[#9AA8D0] whitespace-nowrap">
                        +{ach.rewardCoins} C
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'ODYSSEY STARS', value: `★ ${displayOdysseyStars}/24`, color: '#FFE05C' },
                { label: 'OMEGA ECLIPSE KO', value: (s.omegaDefeated ?? 0).toLocaleString(), color: '#FF88F4' },
                { label: 'TOTAL RUNS', value: s.totalRuns.toLocaleString(), color: '#FFE05C' },
                { label: 'BEST SCORE', value: s.bestScore.toLocaleString(), color: '#78F0A8' },
                { label: 'TOTAL DISTANCE', value: `${s.totalDistance.toLocaleString()}M`, color: '#98D8FF' },
                { label: 'COINS EARNED', value: s.totalCoins.toLocaleString(), color: '#FFE05C' },
                { label: 'ENEMIES STOMPED', value: s.totalStomps.toLocaleString(), color: '#FF9858' },
                { label: 'BOSSES KO', value: s.bossesDefeated.toLocaleString(), color: '#FF6888' },
                { label: 'HIGHEST WORLD', value: `W${s.bestLevel}`, color: '#78F0A8' },
                { label: 'HARDCORE 1.5K+', value: s.hardcoreRuns.toLocaleString(), color: '#FF5874' },
                { label: 'BEST RUN RELICS', value: (s.bestRunRelics ?? 0).toLocaleString(), color: '#C878FF' },
                { label: 'AIR DASHES', value: (s.totalDashes ?? 0).toLocaleString(), color: '#58E8FF' },
                { label: 'SLAM KOs', value: (s.totalSlamKos ?? 0).toLocaleString(), color: '#FF9838' },
                { label: 'RAIL GRIND', value: `${(s.totalGrindMeters ?? 0).toLocaleString()}M`, color: '#FFE858' },
                { label: 'WIND SURVIVED', value: (s.totalWindGustsSurvived ?? 0).toLocaleString(), color: '#78F8E0' },
                { label: 'GHOSTS BEATEN', value: (s.ghostsBeaten ?? 0).toLocaleString(), color: '#78FFF0' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="border-2 border-[#121324] bg-[#161E3A] px-2.5 py-2.5 text-center min-w-0"
                >
                  <p className="font-pixel-ui text-[9px] text-[#B4C4EC] truncate">{stat.label}</p>
                  <p
                    className="mt-1.5 font-pixel-display text-xs truncate"
                    style={{ color: stat.color }}
                  >
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
