import { useEffect, useRef, useState } from 'react';
import { ACHIEVEMENTS_CATALOG, type AchievementsStorageState } from '../game/achievements';
import { JUKEBOX_TRACKS } from '../game/audio';
import type { DailyProgressState } from '../game/daily';
import { isStageUnlocked, ODYSSEY_STAGES, type OdysseyProgress } from '../game/odyssey';
import {
  CAPE_CATALOG,
  GADGET_CATALOG,
  getHeroPrice,
  HAT_CATALOG,
  PET_CATALOG,
  TRAIL_CATALOG,
  UPGRADE_COSTS,
  type ShopState,
} from '../game/shop';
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
import { buildCustomSpriteSet } from '../game/creator';
import { CHARACTER_SPRITES } from '../game/sprites';
import {
  detectDeviceLocation,
  fetchLiveWeather,
  getWeatherEmoji,
  PRESET_CITIES,
  searchCity,
  type CitySearchResult,
  type WeatherCondition,
  type WeatherSettings,
} from '../game/weather';
import { CharacterPreviewIcon, CoinIcon } from './PixelIcons';

export type CommandHubTab = 'play' | 'heroes' | 'weather';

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
  achievements: AchievementsStorageState;
  onClaimAchievement: (id: string) => void;
  // World & Weather tab
  weather: WeatherSettings;
  onWeatherChange: (next: WeatherSettings) => void;
  jukeboxTrack: MusicTrackId;
  onSelectJukeboxTrack: (track: MusicTrackId) => void;
}

const HERO_IDS: CharacterId[] = [
  'stride',
  'lily',
  'knight',
  'ninja',
  'astro',
  'volt',
  'golem',
  'custom',
];

const WEATHER_CONDITIONS: { id: WeatherCondition; label: string; effect: string }[] = [
  { id: 'clear', label: 'CLEAR', effect: 'Crisp sunbeams & standard traction' },
  { id: 'rain', label: 'RAIN', effect: 'Wet reflections + Puddle Hydroplane boost' },
  { id: 'storm', label: 'STORM', effect: 'Dynamic wind gusts + Telegraphed lightning' },
  { id: 'snow', label: 'SNOW', effect: 'Low-friction ice glides + Cushioned drifts' },
  { id: 'fog', label: 'FOG', effect: 'Volumetric mist + Glowing lantern beacons' },
  { id: 'heat', label: 'HEAT', effect: 'Thermal updraft columns + Rising embers' },
];

const GAME_MODES: { id: GameMode; label: string; desc: string }[] = [
  { id: 'odyssey', label: 'ODYSSEY', desc: '8-World Campaign · Stars & Omega Boss' },
  { id: 'endless', label: 'ENDLESS', desc: 'Classic Runner · Boss & Relics every 90s' },
  { id: 'daily', label: 'DAILY', desc: 'Shared Daily Seed + PB Ghost' },
  { id: 'hardcore', label: 'HARDCORE', desc: '1 HP · 1.25× Speed · 2× Rewards' },
  { id: 'bossRush', label: 'BOSS RUSH', desc: 'Non-stop Boss & Relic Gauntlet' },
];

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
  achievements,
  onClaimAchievement,
  weather,
  onWeatherChange,
  jukeboxTrack,
  onSelectJukeboxTrack,
}: CommandHubModalProps) {
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<CitySearchResult[]>([]);
  const [weatherStatus, setWeatherStatus] = useState<string | null>(null);
  const [busyWeather, setBusyWeather] = useState(false);
  const weatherRef = useRef(weather);
  weatherRef.current = weather;
  const syncSeqRef = useRef(0);
  const syncAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      syncAbortRef.current?.abort();
    };
  }, []);

  if (!open) return null;

  const syncCity = async (name: string, lat: number, lon: number) => {
    const seq = ++syncSeqRef.current;
    syncAbortRef.current?.abort();
    const ctrl = new AbortController();
    syncAbortRef.current = ctrl;
    setBusyWeather(true);
    setWeatherStatus('Syncing live weather...');
    try {
      const live = await fetchLiveWeather(lat, lon, ctrl.signal);
      if (ctrl.signal.aborted || seq !== syncSeqRef.current) return;
      onWeatherChange({
        ...weatherRef.current,
        source: 'live',
        liveWeather: live.weather,
        liveIsDay: live.isDay,
        locationName: name,
        temperatureC: live.temperatureC,
        windSpeedKmh: live.windSpeedKmh,
        precipitationMm: live.precipitationMm,
        latitude: lat,
        longitude: lon,
        lastSyncedAt: Date.now(),
      });
      setWeatherStatus(
        `${name}: ${getWeatherEmoji(live.weather)} ${live.temperatureC}°C · Wind ${live.windSpeedKmh} km/h`,
      );
    } catch {
      if (!ctrl.signal.aborted && seq === syncSeqRef.current) {
        setWeatherStatus('Offline — kept cached weather.');
      }
    } finally {
      if (seq === syncSeqRef.current) {
        setBusyWeather(false);
      }
    }
  };

  const handleGpsSync = async () => {
    const seq = ++syncSeqRef.current;
    syncAbortRef.current?.abort();
    setBusyWeather(true);
    setWeatherStatus('Detecting location...');
    const loc = await detectDeviceLocation();
    if (seq !== syncSeqRef.current) return;
    if (!loc.ok) {
      setWeatherStatus(loc.message);
      setBusyWeather(false);
      return;
    }
    await syncCity('My Location', loc.latitude, loc.longitude);
  };

  const handleCitySearch = async () => {
    if (cityQuery.trim().length < 2) return;
    setBusyWeather(true);
    try {
      const results = await searchCity(cityQuery);
      setCityResults(results);
      if (results.length === 0) setWeatherStatus('No matching cities found.');
    } catch {
      setWeatherStatus('City search unavailable offline.');
    } finally {
      setBusyWeather(false);
    }
  };

  const unclaimedCount = achievements.unlockedIds.filter(
    (id) => !achievements.claimedIds.includes(id),
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md modal-safe-area"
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
          <div className="flex items-center gap-1.5 overflow-x-auto" role="tablist" aria-label="Command Hub sections">
            {(
              [
                { id: 'play', label: '🗺️ PLAY' },
                {
                  id: 'heroes',
                  label: `🛡️ HEROES${unclaimedCount > 0 ? ` (${unclaimedCount})` : ''}`,
                },
                { id: 'weather', label: '🌦️ WORLD' },
              ] as { id: CommandHubTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                data-testid={`hub-tab-${tab.id}`}
                onClick={() => onTabChange(tab.id)}
                className={`px-3 py-2 rounded-xl font-pixel-display text-[8px] sm:text-[9px] tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-sky-400 text-slate-950 shadow-[0_0_16px_rgba(56,189,248,0.4)]'
                    : 'bg-white/6 text-slate-300 hover:bg-white/12 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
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
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {activeTab === 'play' && (
            <>
              {/* Modes */}
              <section>
                <h3 className="font-pixel-display text-[9px] uppercase tracking-widest text-sky-300 mb-2.5">
                  Game Mode
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {GAME_MODES.map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSelectGameMode(m.id)}
                      className={`v8-card-lift text-left p-3 rounded-xl border cursor-pointer ${
                        idx === GAME_MODES.length - 1 ? 'sm:col-span-2' : ''
                      } ${
                        gameMode === m.id
                          ? 'border-sky-400 bg-sky-500/20 shadow-[0_0_14px_rgba(56,189,248,0.2)]'
                          : 'border-white/10 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <div className="font-pixel-display text-[10px] text-white">{m.label}</div>
                      <div className="font-pixel-ui text-[10px] text-slate-300 mt-1">{m.desc}</div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Odyssey 8-World Campaign Strip */}
              <section>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="font-pixel-display text-[9px] uppercase tracking-widest text-[#FFE05C]">
                    Odyssey Campaign · 8 Worlds
                  </h3>
                  <button
                    type="button"
                    onClick={() => onToggleOdysseyRemix(!odysseyRemix)}
                    className={`px-2.5 py-1 rounded-lg font-pixel-display text-[8px] border cursor-pointer ${
                      odysseyRemix
                        ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200'
                        : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {odysseyRemix ? '⚡ REMIX+ ON' : 'REMIX+ OFF'}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ODYSSEY_STAGES.map((st) => {
                    const unlocked = isStageUnlocked(odysseyProgress, st.stage);
                    const stars = odysseyProgress.stars[st.stage - 1] ?? 0;
                    return (
                      <button
                        key={st.stage}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => {
                          onSelectOdysseyStage(st.stage);
                          onClose();
                        }}
                        className={`v8-card-lift p-2.5 rounded-xl border text-left flex flex-col justify-between min-h-[68px] ${
                          unlocked
                            ? 'border-white/15 bg-white/6 hover:border-sky-400 hover:bg-sky-500/15 cursor-pointer'
                            : 'border-white/5 bg-slate-950/50 opacity-45 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-pixel-display text-[8px] text-sky-300">
                            W{st.stage}
                          </span>
                          <span className="text-[11px] text-[#FFE05C]">
                            {'★'.repeat(stars)}
                            {'☆'.repeat(3 - stars)}
                          </span>
                        </div>
                        <div className="font-pixel-ui text-[10px] text-white font-bold leading-tight mt-1">
                          {st.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Daily Missions with Progress Bars */}
              <section className="rounded-xl border border-white/12 bg-white/5 p-3.5">
                <div className="flex items-center justify-between mb-2.5 gap-2">
                  <h3 className="font-pixel-display text-[9px] uppercase tracking-widest text-emerald-300">
                    Daily Missions · {daily.streakDays}d Streak
                  </h3>
                  {!daily.claimedToday && (
                    <button
                      type="button"
                      onClick={onClaimDaily}
                      className="v8-btn-play px-3 py-1 rounded-lg font-pixel-display text-[8px] cursor-pointer"
                    >
                      CLAIM STREAK
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {daily.missions.map((m) => {
                    const pct = Math.max(0, Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100)));
                    return (
                      <div
                        key={m.id}
                        className="bg-slate-950/55 border border-white/8 rounded-xl px-3 py-2 flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-pixel-ui text-[11px] text-slate-100">{m.title}</span>
                          <span
                            className={`font-pixel-display text-[8px] shrink-0 ${
                              m.completed ? 'text-emerald-400' : 'text-slate-300'
                            }`}
                          >
                            {m.completed ? 'DONE ✓' : `${m.progress}/${m.target}`}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-[width] duration-200"
                            style={{
                              width: `${pct}%`,
                              background: m.completed
                                ? '#34D399'
                                : 'linear-gradient(90deg, #38BDF8 0%, #FFE05C 100%)',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {activeTab === 'heroes' && (
            <>
              {/* Heroes Roster with Crisp Pixel Sprites — single source of truth from CHARACTER_SPRITES */}
              <section>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="font-pixel-display text-[9px] uppercase tracking-widest text-sky-300">
                    Heroes Roster
                  </h3>
                  {onOpenCreator && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCreator();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/50 font-pixel-display text-[8px] text-[#FFE05C] cursor-pointer"
                    >
                      🎨 HERO CREATOR
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {HERO_IDS.map((heroId) => {
                    const price = getHeroPrice(heroId);
                    const unlocked =
                      heroId === 'custom' || price === 0 || shop.unlockedCharacters.includes(heroId);
                    const equipped = activeCharacterId === heroId;
                    const spriteInfo =
                      heroId === 'custom' && customCharacter
                        ? buildCustomSpriteSet(customCharacter)
                        : heroId === 'custom'
                          ? { name: 'CUSTOM', perk: 'CUSTOM HERO CREATOR' }
                          : (CHARACTER_SPRITES[heroId] ?? CHARACTER_SPRITES.stride);
                    return (
                      <button
                        key={heroId}
                        type="button"
                        onClick={() => {
                          if (heroId === 'custom' && equipped && onOpenCreator) {
                            onClose();
                            onOpenCreator();
                          } else if (unlocked) {
                            onSelectHero(heroId);
                          } else {
                            onBuyHero(heroId);
                          }
                        }}
                        className={`v8-card-lift p-2.5 rounded-xl border text-left flex flex-col gap-1.5 cursor-pointer ${
                          equipped
                            ? 'border-[#FFE05C] bg-amber-400/15 shadow-[0_0_14px_rgba(255,224,92,0.2)]'
                            : 'border-white/12 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="w-9 h-9 rounded-lg bg-slate-950/75 border border-white/10 flex items-center justify-center shrink-0">
                            <CharacterPreviewIcon
                              characterId={heroId}
                              customCharacter={heroId === 'custom' ? customCharacter : undefined}
                              className={`w-6 h-7 ${unlocked ? '' : 'opacity-60'}`}
                            />
                          </div>
                          <span
                            className={`font-pixel-display text-[7px] px-1.5 py-0.5 rounded ${
                              equipped
                                ? 'bg-[#FFE05C] text-slate-950'
                                : unlocked
                                  ? 'bg-white/10 text-sky-200'
                                  : 'bg-amber-500/20 text-[#FFE05C]'
                            }`}
                          >
                            {equipped ? 'ACTIVE' : unlocked ? 'EQUIP' : `${price}C`}
                          </span>
                        </div>
                        <div className="font-pixel-display text-[9px] text-white">
                          {spriteInfo.name}
                        </div>
                        <div className="font-pixel-ui text-[9px] text-slate-300 leading-tight">
                          {spriteInfo.perk}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Core Upgrades & Gadgets */}
              <section>
                <h3 className="font-pixel-display text-[9px] uppercase tracking-widest text-[#FFE05C] mb-2.5">
                  Upgrades &amp; Gadgets
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      { key: 'magnetLevel', name: 'MAGNET DURATION' },
                      { key: 'coinValueLevel', name: 'COIN VALUE' },
                      { key: 'powerupFreqLevel', name: 'POWER-UP FREQUENCY' },
                    ] as const
                  ).map((u) => {
                    const level = shop.upgrades[u.key] ?? 0;
                    const costs = UPGRADE_COSTS[u.key];
                    const maxed = level >= costs.length;
                    const cost = costs[level] ?? 0;
                    return (
                      <button
                        key={u.key}
                        type="button"
                        disabled={maxed}
                        onClick={() => onBuyUpgrade(u.key)}
                        className="v8-card-lift flex items-center justify-between p-2.5 rounded-xl border border-white/12 bg-white/5 hover:bg-white/10 text-left disabled:opacity-50 cursor-pointer"
                      >
                        <div>
                          <div className="font-pixel-display text-[9px] text-white">{u.name}</div>
                          <div className="font-pixel-ui text-[10px] text-slate-400 mt-0.5">
                            Lv {level}/{costs.length}
                          </div>
                        </div>
                        <span className="font-pixel-display text-[9px] text-[#FFE05C]">
                          {maxed ? 'MAX' : `${cost}C`}
                        </span>
                      </button>
                    );
                  })}
                  {GADGET_CATALOG.map((g) => {
                    const owned = shop.unlockedGadgets.includes(g.id);
                    const equipped = shop.equippedGadgets.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => onBuyOrToggleGadget(g.id)}
                        className={`v8-card-lift flex items-center justify-between p-2.5 rounded-xl border text-left cursor-pointer ${
                          equipped
                            ? 'border-emerald-400 bg-emerald-500/15'
                            : 'border-white/12 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div>
                          <div className="font-pixel-display text-[9px] text-white">{g.name}</div>
                          <div className="font-pixel-ui text-[10px] text-slate-300 mt-0.5">
                            {g.desc}
                          </div>
                        </div>
                        <span className="font-pixel-display text-[8px] text-[#FFE05C] shrink-0 ml-2">
                          {equipped ? 'ON' : owned ? 'EQUIP' : `${g.price}C`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Quick Style & Pets */}
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/12 bg-white/5 p-3">
                  <div className="font-pixel-display text-[8px] uppercase text-slate-300 mb-2">
                    Hats &amp; Capes
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {HAT_CATALOG.map((hat) => (
                      <button
                        key={hat.id}
                        type="button"
                        onClick={() => onSelectHat(hat.id)}
                        className={`px-2 py-1 rounded-lg font-pixel-ui text-[10px] cursor-pointer ${
                          shop.activeHat === hat.id
                            ? 'bg-sky-400 text-slate-950 font-bold'
                            : 'bg-white/10 text-slate-200 hover:bg-white/18'
                        }`}
                      >
                        {hat.name}
                      </button>
                    ))}
                    {CAPE_CATALOG.map((cape) => (
                      <button
                        key={cape.id}
                        type="button"
                        onClick={() => onSelectCape(cape.id)}
                        className={`px-2 py-1 rounded-lg font-pixel-ui text-[10px] cursor-pointer ${
                          shop.activeCape === cape.id
                            ? 'bg-fuchsia-400 text-slate-950 font-bold'
                            : 'bg-white/10 text-slate-200 hover:bg-white/18'
                        }`}
                      >
                        {cape.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-white/12 bg-white/5 p-3">
                  <div className="font-pixel-display text-[8px] uppercase text-slate-300 mb-2">
                    Pets &amp; Trails
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PET_CATALOG.map((pet) => (
                      <button
                        key={pet.id}
                        type="button"
                        onClick={() => onSelectPet(pet.id)}
                        className={`px-2 py-1 rounded-lg font-pixel-ui text-[10px] cursor-pointer ${
                          shop.activePet === pet.id
                            ? 'bg-emerald-400 text-slate-950 font-bold'
                            : 'bg-white/10 text-slate-200 hover:bg-white/18'
                        }`}
                      >
                        {pet.name}
                      </button>
                    ))}
                    {TRAIL_CATALOG.map((tr) => (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => onSelectTrail(tr.id)}
                        className={`px-2 py-1 rounded-lg font-pixel-ui text-[10px] cursor-pointer ${
                          shop.activeTrail === tr.id
                            ? 'bg-amber-400 text-slate-950 font-bold'
                            : 'bg-white/10 text-slate-200 hover:bg-white/18'
                        }`}
                      >
                        {tr.name}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Trophies */}
              <section>
                <h3 className="font-pixel-display text-[9px] uppercase tracking-widest text-[#FFE05C] mb-2">
                  Trophies ({achievements.unlockedIds.length}/{ACHIEVEMENTS_CATALOG.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                  {ACHIEVEMENTS_CATALOG.map((ach) => {
                    const unlocked = achievements.unlockedIds.includes(ach.id);
                    const claimed = achievements.claimedIds.includes(ach.id);
                    return (
                      <div
                        key={ach.id}
                        className={`flex items-center justify-between p-2.5 rounded-xl border text-xs ${
                          unlocked
                            ? 'border-amber-400/45 bg-amber-500/12'
                            : 'border-white/8 bg-slate-950/45 opacity-60'
                        }`}
                      >
                        <div>
                          <div className="font-pixel-display text-[8px] text-white">{ach.title}</div>
                          <div className="font-pixel-ui text-[10px] text-slate-300 mt-0.5">
                            {ach.desc}
                          </div>
                        </div>
                        {unlocked && !claimed ? (
                          <button
                            type="button"
                            onClick={() => onClaimAchievement(ach.id)}
                            className="px-2.5 py-1 rounded-lg bg-[#FFE05C] text-slate-950 font-pixel-display text-[8px] cursor-pointer shrink-0"
                          >
                            +{ach.rewardCoins}C
                          </button>
                        ) : (
                          <span className="font-pixel-display text-[8px] text-slate-400 shrink-0 ml-2">
                            {claimed ? '✓' : 'LOCKED'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {activeTab === 'weather' && (
            <>
              {/* 3D Voxel Mode (Beta) */}
              <section className="rounded-xl border border-cyan-400/40 bg-gradient-to-br from-cyan-500/14 via-slate-900/60 to-fuchsia-500/12 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-pixel-display text-[10px] text-[#78FAFF]">
                        🧊 3D Voxel Mode
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/50 font-pixel-display text-[7px] text-[#FFE05C]">
                        BETA
                      </span>
                    </div>
                    <div className="font-pixel-ui text-[10px] text-slate-300 mt-0.5">
                      Real-time WebGL2 sculpted voxel sprites, 1024px PCF soft shadows &amp; 3D biomes · Keys <span className="text-cyan-200">3</span> / <span className="text-cyan-200">C</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="hub-3d-toggle"
                    onClick={() =>
                      onWeatherChange({
                        ...weather,
                        render3D: !weather.render3D,
                      })
                    }
                    className={`px-3 py-2 rounded-xl font-pixel-display text-[8px] transition cursor-pointer shrink-0 ${
                      weather.render3D
                        ? 'bg-[#58F0FF] text-slate-950 shadow-[0_0_16px_rgba(88,240,255,0.45)]'
                        : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                    }`}
                  >
                    {weather.render3D ? '3D ON' : '2D CLASSIC'}
                  </button>
                </div>

                {weather.render3D && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {(
                      [
                        {
                          id: 'diorama' as const,
                          label: '🎥 3D DIORAMA',
                          desc: 'Elevated 3/4 oblique · crisp platforming',
                        },
                        {
                          id: 'chase' as const,
                          label: '🚀 3D CHASE',
                          desc: 'Angled behind-runner corridor view',
                        },
                      ] as const
                    ).map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        data-testid={`camera-3d-${cam.id}`}
                        onClick={() => onWeatherChange({ ...weather, camera3D: cam.id })}
                        className={`p-2 rounded-xl border text-left cursor-pointer transition-all ${
                          weather.camera3D === cam.id
                            ? 'border-fuchsia-300 bg-fuchsia-500/25 shadow-[0_0_12px_rgba(232,121,249,0.28)]'
                            : 'border-white/10 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div className="font-pixel-display text-[8px] text-white">{cam.label}</div>
                        <div className="font-pixel-ui text-[10px] text-slate-300 mt-0.5 leading-tight">
                          {cam.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* Weather Physics Gameplay Toggle */}
              <section className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-sky-400/35 bg-sky-500/12">
                <div>
                  <div className="font-pixel-display text-[10px] text-sky-200">
                    Interactive Weather Physics
                  </div>
                  <div className="font-pixel-ui text-[10px] text-slate-300 mt-0.5">
                    Rain puddles hydroplane, storm wind &amp; lightning, snow ice glides, heat updrafts
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onWeatherChange({
                      ...weather,
                      weatherPhysicsEnabled: !weather.weatherPhysicsEnabled,
                    })
                  }
                  className={`px-3 py-2 rounded-xl font-pixel-display text-[8px] transition cursor-pointer shrink-0 ${
                    weather.weatherPhysicsEnabled
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-slate-700 text-slate-200'
                  }`}
                >
                  {weather.weatherPhysicsEnabled ? 'PHYSICS ON' : 'VISUAL ONLY'}
                </button>
              </section>

              {/* Weather Source + Manual Sandbox */}
              <section>
                <h3 className="font-pixel-display text-[9px] uppercase tracking-widest text-sky-300 mb-2">
                  Weather Engine Mode
                </h3>
                <div className="flex gap-2 mb-3">
                  {(['biome', 'manual', 'live'] as const).map((src) => (
                    <button
                      key={src}
                      type="button"
                      data-testid={`weather-source-${src}`}
                      onClick={() => onWeatherChange({ ...weather, source: src })}
                      className={`flex-1 py-2 rounded-xl font-pixel-display text-[8px] uppercase cursor-pointer transition-all ${
                        weather.source === src
                          ? 'bg-sky-400 text-slate-950 shadow-[0_0_12px_rgba(56,189,248,0.35)]'
                          : 'bg-white/6 text-slate-300 hover:bg-white/12'
                      }`}
                    >
                      {src === 'biome' ? 'Auto Biome' : src === 'manual' ? 'Sandbox' : 'Live Sync'}
                    </button>
                  ))}
                </div>

                {weather.source === 'manual' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {WEATHER_CONDITIONS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        data-testid={`sandbox-weather-${c.id}`}
                        onClick={() => onWeatherChange({ ...weather, manualWeather: c.id })}
                        className={`v8-card-lift p-2.5 rounded-xl border text-left cursor-pointer ${
                          weather.manualWeather === c.id
                            ? 'border-sky-400 bg-sky-500/20 shadow-[0_0_12px_rgba(56,189,248,0.22)]'
                            : 'border-white/10 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div className="font-pixel-display text-[9px] text-white">
                          {getWeatherEmoji(c.id)} {c.label}
                        </div>
                        <div className="font-pixel-ui text-[10px] text-slate-300 mt-1 leading-tight">
                          {c.effect}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {weather.source === 'live' && (
                  <div className="space-y-3 rounded-xl border border-white/12 bg-white/5 p-3.5">
                    {weather.locationName && weather.liveWeather && (
                      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950/70 border border-sky-400/25">
                        <div className="flex items-center gap-2">
                          <span className="text-lg">{getWeatherEmoji(weather.liveWeather)}</span>
                          <div>
                            <div className="font-pixel-display text-[9px] text-white">
                              {weather.locationName}
                            </div>
                            <div className="font-pixel-ui text-[10px] text-sky-300">
                              {weather.liveWeather.toUpperCase()} · {weather.liveIsDay ? 'DAY' : 'NIGHT'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 font-pixel-ui text-[11px] text-slate-200">
                          {weather.temperatureC !== null && <span>🌡️ {weather.temperatureC}°C</span>}
                          {weather.windSpeedKmh !== null && <span>💨 {weather.windSpeedKmh} km/h</span>}
                          {weather.precipitationMm !== null && <span>💧 {weather.precipitationMm} mm</span>}
                        </div>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busyWeather}
                        onClick={handleGpsSync}
                        className="px-3 py-2 rounded-xl bg-sky-400 text-slate-950 font-pixel-display text-[8px] disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        📍 GPS
                      </button>
                      <input
                        type="text"
                        value={cityQuery}
                        onChange={(e) => setCityQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleCitySearch();
                        }}
                        placeholder="Search city..."
                        className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-slate-950 border border-white/15 font-pixel-ui text-xs text-white"
                      />
                      <button
                        type="button"
                        disabled={busyWeather}
                        onClick={handleCitySearch}
                        className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 font-pixel-display text-[8px] cursor-pointer"
                      >
                        FIND
                      </button>
                    </div>
                    {weatherStatus && (
                      <div className="font-pixel-ui text-[11px] text-sky-300">{weatherStatus}</div>
                    )}
                    {cityResults.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {cityResults.map((c) => (
                          <button
                            key={`${c.name}-${c.latitude}`}
                            type="button"
                            onClick={() => syncCity(c.name, c.latitude, c.longitude)}
                            className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 font-pixel-ui text-[11px] cursor-pointer"
                          >
                            {c.name}, {c.country}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_CITIES.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => syncCity(c.name, c.latitude, c.longitude)}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 font-pixel-ui text-[11px] cursor-pointer"
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Theme, Time of Day & Jukebox */}
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/12 bg-white/5 p-3">
                  <div className="font-pixel-display text-[8px] uppercase text-slate-300 mb-2">
                    Visual Theme
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['classic', 'winter', 'christmas', 'neon', 'plastic'] as const).map((th) => (
                      <button
                        key={th}
                        type="button"
                        data-testid={`theme-btn-${th}`}
                        onClick={() => onWeatherChange({ ...weather, theme: th })}
                        className={`px-2.5 py-2 rounded-lg font-pixel-display text-[8px] uppercase cursor-pointer transition-all ${
                          th === 'plastic' ? 'col-span-2' : ''
                        } ${
                          weather.theme === th
                            ? th === 'plastic'
                              ? 'bg-[#FFD618] text-slate-950 shadow-[0_0_14px_rgba(255,214,24,0.45)]'
                              : 'bg-sky-400 text-slate-950'
                            : 'bg-white/10 text-slate-200 hover:bg-white/18'
                        }`}
                      >
                        {th === 'plastic' ? '🧱 PLASTIC BRICK' : th}
                      </button>
                    ))}
                  </div>
                  <div className="font-pixel-display text-[8px] uppercase text-slate-300 mt-3 mb-2">
                    Time of Day
                  </div>
                  <div className="flex gap-1.5">
                    {(['auto', 'day', 'night'] as const).map((tod) => (
                      <button
                        key={tod}
                        type="button"
                        onClick={() => onWeatherChange({ ...weather, timeOfDay: tod })}
                        className={`flex-1 py-1.5 rounded-lg font-pixel-display text-[8px] uppercase cursor-pointer ${
                          weather.timeOfDay === tod
                            ? 'bg-[#FFE05C] text-slate-950'
                            : 'bg-white/10 text-slate-200 hover:bg-white/18'
                        }`}
                      >
                        {tod}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-white/12 bg-white/5 p-3">
                  <div className="font-pixel-display text-[8px] uppercase text-slate-300 mb-2">
                    Jukebox Track
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pr-1">
                    {JUKEBOX_TRACKS.map((tr) => (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => onSelectJukeboxTrack(tr.id)}
                        className={`px-2.5 py-1 rounded-lg font-pixel-ui text-[10px] cursor-pointer ${
                          jukeboxTrack === tr.id
                            ? 'bg-fuchsia-400 text-slate-950 font-bold'
                            : 'bg-white/10 text-slate-200 hover:bg-white/18'
                        }`}
                      >
                        {tr.label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
