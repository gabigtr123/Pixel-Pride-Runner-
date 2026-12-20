import { useState } from 'react';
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
  GameMode,
  GadgetId,
  HatId,
  MusicTrackId,
  PetId,
  TrailId,
} from '../game/types';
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
  onSelectHero: (id: CharacterId) => void;
  onBuyHero: (id: CharacterId) => void;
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

const HERO_META: { id: CharacterId; name: string; perk: string; color: string }[] = [
  { id: 'stride', name: 'STRIDE', perk: 'Balanced Runner', color: '#3B82F6' },
  { id: 'lily', name: 'LILY', perk: 'High Double Jump', color: '#EC4899' },
  { id: 'knight', name: 'KNIGHT', perk: '4 Max Hearts', color: '#94A3B8' },
  { id: 'ninja', name: 'NINJA', perk: 'Smoke Dash I-Frames', color: '#A855F7' },
  { id: 'astro', name: 'ASTRO', perk: 'Low-G Air Glide', color: '#06B6D4' },
  { id: 'volt', name: 'VOLT', perk: 'Shock Chain Dash', color: '#FACC15' },
  { id: 'golem', name: 'GOLEM', perk: 'Heavy Slam & Wind Immunity', color: '#34D399' },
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
  onSelectHero,
  onBuyHero,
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

  if (!open) return null;

  const syncCity = async (name: string, lat: number, lon: number) => {
    setBusyWeather(true);
    setWeatherStatus('Syncing live weather...');
    try {
      const live = await fetchLiveWeather(lat, lon);
      onWeatherChange({
        ...weather,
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
      setWeatherStatus('Offline — kept cached weather.');
    } finally {
      setBusyWeather(false);
    }
  };

  const handleGpsSync = async () => {
    setBusyWeather(true);
    setWeatherStatus('Detecting location...');
    const loc = await detectDeviceLocation();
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Command Hub"
    >
      <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl border border-white/15 bg-slate-900/95 text-slate-100 shadow-2xl overflow-hidden">
        {/* Top Header + 3-Tab Switcher */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-slate-950/60">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'play', label: 'PLAY' },
                { id: 'heroes', label: `HEROES & GEAR${unclaimedCount > 0 ? ` (${unclaimedCount})` : ''}` },
                { id: 'weather', label: 'WORLD & WEATHER' },
              ] as { id: CommandHubTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold tracking-wide transition ${
                  activeTab === tab.id
                    ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/25'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-amber-300">🪙 {shop.coinsBank}</span>
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold"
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
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-sky-300 mb-2">
                  Game Mode
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {GAME_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSelectGameMode(m.id)}
                      className={`text-left p-2.5 rounded-xl border transition ${
                        gameMode === m.id
                          ? 'border-sky-400 bg-sky-500/15'
                          : 'border-white/10 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{m.label}</div>
                      <div className="text-[11px] text-slate-400">{m.desc}</div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Odyssey 8-World Campaign Strip */}
              <section>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Odyssey Campaign (8 Worlds)
                  </h3>
                  <button
                    type="button"
                    onClick={() => onToggleOdysseyRemix(!odysseyRemix)}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold border ${
                      odysseyRemix
                        ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200'
                        : 'border-white/10 bg-white/5 text-slate-400'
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
                        className={`p-2 rounded-xl border text-left transition ${
                          unlocked
                            ? 'border-white/15 bg-white/5 hover:border-sky-400 hover:bg-sky-500/10'
                            : 'border-white/5 bg-slate-950/40 opacity-45 cursor-not-allowed'
                        }`}
                      >
                        <div className="text-[10px] font-bold text-sky-300">W{st.stage}</div>
                        <div className="text-xs font-bold truncate">{st.name}</div>
                        <div className="text-[11px] text-amber-300 mt-0.5">
                          {'★'.repeat(stars)}
                          {'☆'.repeat(3 - stars)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Daily Missions */}
              <section className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    Daily Missions · {daily.streakDays}d Streak
                  </h3>
                  {!daily.claimedToday && (
                    <button
                      type="button"
                      onClick={onClaimDaily}
                      className="px-2.5 py-1 rounded-lg bg-emerald-400 text-slate-950 text-[11px] font-extrabold"
                    >
                      CLAIM DAILY BONUS
                    </button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {daily.missions.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between text-xs bg-slate-950/50 rounded-lg px-2.5 py-1.5"
                    >
                      <span>{m.title}</span>
                      <span className={m.completed ? 'text-emerald-400 font-bold' : 'text-slate-400'}>
                        {m.completed ? 'DONE ✓' : `${m.progress}/${m.target}`}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {activeTab === 'heroes' && (
            <>
              {/* Heroes Roster */}
              <section>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-sky-300 mb-2">
                  Heroes
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {HERO_META.map((h) => {
                    const unlocked = shop.unlockedCharacters.includes(h.id);
                    const equipped = activeCharacterId === h.id;
                    const price = getHeroPrice(h.id);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => (unlocked ? onSelectHero(h.id) : onBuyHero(h.id))}
                        className={`p-2.5 rounded-xl border text-left transition ${
                          equipped
                            ? 'border-sky-400 bg-sky-500/20'
                            : 'border-white/10 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold flex items-center gap-1.5">
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: h.color }}
                            />
                            {h.name}
                          </span>
                          <span className="text-[10px] font-bold text-amber-300">
                            {equipped ? 'EQUIPPED' : unlocked ? 'SELECT' : `🪙 ${price}`}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{h.perk}</div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Core Upgrades */}
              <section>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                  Upgrades &amp; Gadgets
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      { key: 'magnetLevel', name: 'Magnet Duration' },
                      { key: 'coinValueLevel', name: 'Coin Value' },
                      { key: 'powerupFreqLevel', name: 'Power-Up Frequency' },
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
                        className="flex items-center justify-between p-2.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-left disabled:opacity-50"
                      >
                        <div>
                          <div className="text-xs font-bold">{u.name}</div>
                          <div className="text-[10px] text-slate-400">
                            Lv {level}/{costs.length}
                          </div>
                        </div>
                        <span className="text-xs font-extrabold text-amber-300">
                          {maxed ? 'MAX' : `🪙 ${cost}`}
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
                        className={`flex items-center justify-between p-2.5 rounded-xl border text-left ${
                          equipped
                            ? 'border-emerald-400 bg-emerald-500/15'
                            : 'border-white/10 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold">{g.name}</div>
                          <div className="text-[10px] text-slate-400">{g.desc}</div>
                        </div>
                        <span className="text-[11px] font-bold text-amber-300">
                          {equipped ? 'ON' : owned ? 'EQUIP' : `🪙 ${g.price}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Quick Style & Pets */}
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-400 mb-1.5">Hats &amp; Capes</div>
                  <div className="flex flex-wrap gap-1.5">
                    {HAT_CATALOG.map((hat) => (
                      <button
                        key={hat.id}
                        type="button"
                        onClick={() => onSelectHat(hat.id)}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold ${
                          shop.activeHat === hat.id
                            ? 'bg-sky-400 text-slate-950'
                            : 'bg-white/10 text-slate-200'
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
                        className={`px-2 py-1 rounded-md text-[10px] font-bold ${
                          shop.activeCape === cape.id
                            ? 'bg-fuchsia-400 text-slate-950'
                            : 'bg-white/10 text-slate-200'
                        }`}
                      >
                        {cape.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-400 mb-1.5">Pets &amp; Trails</div>
                  <div className="flex flex-wrap gap-1.5">
                    {PET_CATALOG.map((pet) => (
                      <button
                        key={pet.id}
                        type="button"
                        onClick={() => onSelectPet(pet.id)}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold ${
                          shop.activePet === pet.id
                            ? 'bg-emerald-400 text-slate-950'
                            : 'bg-white/10 text-slate-200'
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
                        className={`px-2 py-1 rounded-md text-[10px] font-bold ${
                          shop.activeTrail === tr.id
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/10 text-slate-200'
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
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                  Trophies ({achievements.unlockedIds.length}/{ACHIEVEMENTS_CATALOG.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                  {ACHIEVEMENTS_CATALOG.map((ach) => {
                    const unlocked = achievements.unlockedIds.includes(ach.id);
                    const claimed = achievements.claimedIds.includes(ach.id);
                    return (
                      <div
                        key={ach.id}
                        className={`flex items-center justify-between p-2 rounded-lg border text-xs ${
                          unlocked
                            ? 'border-amber-400/40 bg-amber-500/10'
                            : 'border-white/5 bg-slate-950/40 opacity-60'
                        }`}
                      >
                        <div>
                          <div className="font-bold">{ach.title}</div>
                          <div className="text-[10px] text-slate-400">{ach.desc}</div>
                        </div>
                        {unlocked && !claimed ? (
                          <button
                            type="button"
                            onClick={() => onClaimAchievement(ach.id)}
                            className="px-2 py-1 rounded bg-amber-400 text-slate-950 text-[10px] font-extrabold"
                          >
                            +{ach.rewardCoins}
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400">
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
              {/* Weather Physics Gameplay Toggle */}
              <section className="flex items-center justify-between p-3 rounded-xl border border-sky-400/30 bg-sky-500/10">
                <div>
                  <div className="text-xs font-extrabold text-sky-200">
                    Interactive Weather Physics
                  </div>
                  <div className="text-[11px] text-slate-300">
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
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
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
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-sky-300 mb-2">
                  Weather Engine Mode
                </h3>
                <div className="flex gap-2 mb-3">
                  {(['biome', 'manual', 'live'] as const).map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => onWeatherChange({ ...weather, source: src })}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold uppercase ${
                        weather.source === src
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {src === 'biome' ? 'Auto Biome' : src === 'manual' ? 'Manual Sandbox' : 'Live Weather'}
                    </button>
                  ))}
                </div>

                {weather.source === 'manual' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {WEATHER_CONDITIONS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onWeatherChange({ ...weather, manualWeather: c.id })}
                        className={`p-2.5 rounded-xl border text-left transition ${
                          weather.manualWeather === c.id
                            ? 'border-sky-400 bg-sky-500/20'
                            : 'border-white/10 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div className="text-xs font-extrabold">
                          {getWeatherEmoji(c.id)} {c.label}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{c.effect}</div>
                      </button>
                    ))}
                  </div>
                )}

                {weather.source === 'live' && (
                  <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/5 p-3">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busyWeather}
                        onClick={handleGpsSync}
                        className="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-extrabold disabled:opacity-50"
                      >
                        📍 Use My GPS
                      </button>
                      <input
                        type="text"
                        value={cityQuery}
                        onChange={(e) => setCityQuery(e.target.value)}
                        placeholder="Search city..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyWeather}
                        onClick={handleCitySearch}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold"
                      >
                        Find
                      </button>
                    </div>
                    {weatherStatus && <div className="text-[11px] text-sky-300">{weatherStatus}</div>}
                    {cityResults.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {cityResults.map((c) => (
                          <button
                            key={`${c.name}-${c.latitude}`}
                            type="button"
                            onClick={() => syncCity(c.name, c.latitude, c.longitude)}
                            className="px-2.5 py-1 rounded-md bg-sky-500/20 border border-sky-400/40 text-xs"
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
                          className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[11px]"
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
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400 mb-2">Visual Theme</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['classic', 'winter', 'christmas', 'neon'] as const).map((th) => (
                      <button
                        key={th}
                        type="button"
                        onClick={() => onWeatherChange({ ...weather, theme: th })}
                        className={`px-2.5 py-1 rounded-md text-xs font-bold uppercase ${
                          weather.theme === th ? 'bg-sky-400 text-slate-950' : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {th}
                      </button>
                    ))}
                  </div>
                  <div className="text-[10px] font-bold uppercase text-slate-400 mt-3 mb-1.5">
                    Time of Day
                  </div>
                  <div className="flex gap-1.5">
                    {(['auto', 'day', 'night'] as const).map((tod) => (
                      <button
                        key={tod}
                        type="button"
                        onClick={() => onWeatherChange({ ...weather, timeOfDay: tod })}
                        className={`flex-1 py-1 rounded-md text-xs font-bold uppercase ${
                          weather.timeOfDay === tod ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {tod}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400 mb-2">Jukebox Track</div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {JUKEBOX_TRACKS.map((tr) => (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => onSelectJukeboxTrack(tr.id)}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold ${
                          jukeboxTrack === tr.id
                            ? 'bg-fuchsia-400 text-slate-950'
                            : 'bg-white/10 text-slate-300'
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
