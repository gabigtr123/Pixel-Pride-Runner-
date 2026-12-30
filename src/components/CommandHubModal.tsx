import { useRef } from 'react';
import type { AchievementsStorageState } from '../game/achievements';
import type { DailyProgressState } from '../game/daily';
import type { OdysseyProgress } from '../game/odyssey';
import type { ShopState } from '../game/shop';
import type {
  CapeId,
  CharacterId,
  CustomCharacterConfig,
  GameMode,
  GadgetId,
  HatId,
  MusicTrackId,
  PetId,
  TrailId,
} from '../game/types';
import type { WeatherSettings } from '../game/weather';
import { CommandHubHeroesTab } from './CommandHubHeroesTab';
import { CommandHubPlayTab } from './CommandHubPlayTab';
import { CommandHubWeatherTab } from './CommandHubWeatherTab';
import { CoinIcon } from './PixelIcons';
import { useDialogFocus } from './useDialogFocus';

export type CommandHubTab = 'play' | 'heroes' | 'weather';

const TAB_ORDER: CommandHubTab[] = ['play', 'heroes', 'weather'];

interface CommandHubModalProps {
  open: boolean;
  activeTab: CommandHubTab;
  onTabChange: (tab: CommandHubTab) => void;
  onClose: () => void;
  // Play tab
  gameMode: GameMode;
  onSelectGameMode: (mode: GameMode) => void;
  odysseyProgress: OdysseyProgress;
  odysseyRemix: boolean;
  onToggleOdysseyRemix: (next: boolean) => void;
  onSelectOdysseyStage: (stage: number) => void;
  daily: DailyProgressState;
  onClaimDaily: () => void;
  // Heroes & Gear tab
  shop: ShopState;
  activeCharacterId: CharacterId;
  customCharacter?: CustomCharacterConfig;
  onSelectHero: (id: CharacterId) => void;
  onBuyHero: (id: CharacterId) => void;
  onOpenCreator?: () => void;
  onBuyUpgrade: (key: 'magnetLevel' | 'coinValueLevel' | 'powerupFreqLevel') => void;
  onSelectHat: (id: HatId) => void;
  onSelectCape: (id: CapeId) => void;
  onSelectPet: (id: PetId) => void;
  onSelectTrail: (id: TrailId) => void;
  onBuyOrToggleGadget: (id: GadgetId) => void;
  onBuyExtraGadgetSlot?: () => void;
  achievements: AchievementsStorageState;
  onClaimAchievement: (id: string) => void;
  // World & Weather tab
  weather: WeatherSettings;
  onWeatherChange: (next: WeatherSettings) => void;
  jukeboxTrack: MusicTrackId;
  onSelectJukeboxTrack: (track: MusicTrackId) => void;
}

export function CommandHubModal({
  open,
  activeTab,
  onTabChange,
  onClose,
  gameMode,
  onSelectGameMode,
  odysseyProgress,
  odysseyRemix,
  onToggleOdysseyRemix,
  onSelectOdysseyStage,
  daily,
  onClaimDaily,
  shop,
  activeCharacterId,
  customCharacter,
  onSelectHero,
  onBuyHero,
  onOpenCreator,
  onBuyUpgrade,
  onSelectHat,
  onSelectCape,
  onSelectPet,
  onSelectTrail,
  onBuyOrToggleGadget,
  onBuyExtraGadgetSlot,
  achievements,
  onClaimAchievement,
  weather,
  onWeatherChange,
  jukeboxTrack,
  onSelectJukeboxTrack,
}: CommandHubModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<CommandHubTab, HTMLButtonElement | null>>>({});

  useDialogFocus(open, dialogRef, onClose);

  if (!open) return null;

  const unclaimedCount = achievements.unlockedIds.filter(
    (id) => !achievements.claimedIds.includes(id),
  ).length;

  const tabs: { id: CommandHubTab; label: string }[] = [
    { id: 'play', label: '🗺️ PLAY' },
    {
      id: 'heroes',
      label: `🛡️ HEROES${unclaimedCount > 0 ? ` (${unclaimedCount})` : ''}`,
    },
    { id: 'weather', label: '🌦️ WORLD' },
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = TAB_ORDER.indexOf(activeTab);
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TAB_ORDER.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TAB_ORDER.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      const nextTab = TAB_ORDER[nextIdx];
      onTabChange(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md modal-safe-area focus:outline-none"
      role="dialog"
      aria-modal="true"
      aria-label="Command Hub"
      data-testid="command-hub-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="v8-glass v8-pop-in w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl text-slate-100 overflow-hidden">
        {/* Top Header + 3-Tab Switcher */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-3 border-b border-white/10 bg-slate-950/60">
          <div
            className="flex items-center gap-1.5 overflow-x-auto"
            role="tablist"
            aria-label="Command Hub sections"
            onKeyDown={handleTabKeyDown}
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  id={`hub-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`hub-panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  data-testid={`hub-tab-${tab.id}`}
                  onClick={() => onTabChange(tab.id)}
                  className={`px-3 py-2 rounded-xl font-pixel-display text-[8px] sm:text-[9px] tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                    selected
                      ? 'bg-sky-400 text-slate-950 shadow-[0_0_16px_rgba(56,189,248,0.4)]'
                      : 'bg-white/6 text-slate-300 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/70 border border-amber-300/30 font-pixel-display text-[9px] text-[#FFE05C]">
              <CoinIcon className="w-3.5 h-3.5" />
              {shop.coinsBank.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Command Hub"
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-pixel-display text-[10px] cursor-pointer flex items-center justify-center"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Scrollable Tab Body */}
        <div
          role="tabpanel"
          id={`hub-panel-${activeTab}`}
          aria-labelledby={`hub-tab-${activeTab}`}
          className="flex-1 overflow-y-auto p-4 space-y-5"
        >
          {activeTab === 'play' && (
            <CommandHubPlayTab
              gameMode={gameMode}
              onSelectGameMode={onSelectGameMode}
              odysseyProgress={odysseyProgress}
              odysseyRemix={odysseyRemix}
              onToggleOdysseyRemix={onToggleOdysseyRemix}
              onSelectOdysseyStage={onSelectOdysseyStage}
              daily={daily}
              onClaimDaily={onClaimDaily}
              onClose={onClose}
            />
          )}
          {activeTab === 'heroes' && (
            <CommandHubHeroesTab
              shop={shop}
              activeCharacterId={activeCharacterId}
              customCharacter={customCharacter}
              onSelectHero={onSelectHero}
              onBuyHero={onBuyHero}
              onOpenCreator={onOpenCreator}
              onBuyUpgrade={onBuyUpgrade}
              onSelectHat={onSelectHat}
              onSelectCape={onSelectCape}
              onSelectPet={onSelectPet}
              onSelectTrail={onSelectTrail}
              onBuyOrToggleGadget={onBuyOrToggleGadget}
              onBuyExtraGadgetSlot={onBuyExtraGadgetSlot}
              achievements={achievements}
              onClaimAchievement={onClaimAchievement}
              onClose={onClose}
            />
          )}
          {activeTab === 'weather' && (
            <CommandHubWeatherTab
              weather={weather}
              onWeatherChange={onWeatherChange}
              jukeboxTrack={jukeboxTrack}
              onSelectJukeboxTrack={onSelectJukeboxTrack}
            />
          )}
        </div>
      </div>
    </div>
  );
}
