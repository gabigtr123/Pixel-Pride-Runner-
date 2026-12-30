import { useEffect, useRef, useState } from 'react';
import { JUKEBOX_TRACKS } from '../game/audio';
import type { MusicTrackId } from '../game/types';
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

const WEATHER_CONDITIONS: { id: WeatherCondition; label: string; effect: string }[] = [
  { id: 'clear', label: 'CLEAR', effect: 'Crisp sunbeams & standard traction' },
  { id: 'rain', label: 'RAIN', effect: 'Wet reflections + Puddle Hydroplane boost' },
  { id: 'storm', label: 'STORM', effect: 'Dynamic wind gusts + Telegraphed lightning' },
  { id: 'snow', label: 'SNOW', effect: 'Low-friction ice glides + Cushioned drifts' },
  { id: 'fog', label: 'FOG', effect: 'Volumetric mist + Glowing lantern beacons' },
  { id: 'heat', label: 'HEAT', effect: 'Thermal updraft columns + Rising embers' },
];

export interface CommandHubWeatherTabProps {
  weather: WeatherSettings;
  onWeatherChange: (next: WeatherSettings) => void;
  jukeboxTrack: MusicTrackId;
  onSelectJukeboxTrack: (track: MusicTrackId) => void;
}

export function CommandHubWeatherTab({
  weather,
  onWeatherChange,
  jukeboxTrack,
  onSelectJukeboxTrack,
}: CommandHubWeatherTabProps) {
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
      syncSeqRef.current += 1;
      syncAbortRef.current?.abort();
    };
  }, []);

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
    const seq = ++syncSeqRef.current;
    syncAbortRef.current?.abort();
    const ctrl = new AbortController();
    syncAbortRef.current = ctrl;
    setBusyWeather(true);
    try {
      const results = await searchCity(cityQuery, ctrl.signal);
      if (ctrl.signal.aborted || seq !== syncSeqRef.current) return;
      setCityResults(results);
      if (results.length === 0) setWeatherStatus('No matching cities found.');
    } catch {
      if (!ctrl.signal.aborted && seq === syncSeqRef.current) {
        setWeatherStatus('City search unavailable offline.');
      }
    } finally {
      if (seq === syncSeqRef.current) {
        setBusyWeather(false);
      }
    }
  };

  return (
    <>
      {/* 3D Voxel Mode (Beta — Lateral Side View) */}
      <section className="rounded-xl border border-cyan-400/40 bg-gradient-to-br from-cyan-500/14 via-slate-900/60 to-sky-500/12 p-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-pixel-display text-[10px] text-[#78FAFF]">
                🧊 3D Mode
              </span>
              <span className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/50 font-pixel-display text-[7px] text-[#FFE05C]">
                BETA
              </span>
            </div>
            <div className="font-pixel-ui text-[10px] text-slate-300 mt-0.5">
              Lateral 3D voxel view with real-time WebGL2 shadows &amp; 3D biomes · Key{' '}
              <span className="text-cyan-200">3</span>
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
                ? 'bg-cyan-400 text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.45)]'
                : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
            }`}
          >
            {weather.render3D ? '3D ON' : '2D CLASSIC'}
          </button>
        </div>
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
                aria-label="Search city for live weather"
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
  );
}
