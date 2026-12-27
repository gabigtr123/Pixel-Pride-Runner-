import { DAY_NIGHT_CYCLE_SECONDS } from './constants';
import type { BiomePalette } from './types';

export type ThemeMode = 'classic' | 'winter' | 'christmas' | 'neon' | 'plastic';
export type WeatherCondition = 'clear' | 'rain' | 'storm' | 'snow' | 'fog' | 'heat';
export type WeatherSource = 'biome' | 'live' | 'manual';
export type TimeOfDayMode = 'auto' | 'day' | 'night';
export type Camera3DMode = 'diorama' | 'chase';

export interface WeatherSettings {
  theme: ThemeMode;
  render3D: boolean;
  camera3D: Camera3DMode;
  timeOfDay: TimeOfDayMode;
  source: WeatherSource;
  manualWeather: WeatherCondition;
  weatherPhysicsEnabled: boolean;
  liveWeather: WeatherCondition | null;
  liveIsDay: boolean | null;
  locationName: string;
  temperatureC: number | null;
  windSpeedKmh: number | null;
  precipitationMm: number | null;
  latitude: number | null;
  longitude: number | null;
  lastSyncedAt: number | null;
}

export interface CitySearchResult {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
}

export const WEATHER_STORAGE_KEY = 'pixel_stride_weather_v1';

export const PRESET_CITIES: CitySearchResult[] = [
  { name: 'Bucharest', country: 'RO', latitude: 44.4268, longitude: 26.1025 },
  { name: 'London', country: 'GB', latitude: 51.5074, longitude: -0.1278 },
  { name: 'New York', country: 'US', latitude: 40.7128, longitude: -74.006 },
  { name: 'Tokyo', country: 'JP', latitude: 35.6762, longitude: 139.6503 },
  { name: 'Oslo', country: 'NO', latitude: 59.9139, longitude: 10.7522 },
  { name: 'Reykjavik', country: 'IS', latitude: 64.1466, longitude: -21.9426 },
];

export const WINTER_BIOME_PALETTE: BiomePalette = {
  name: 'WINTER WONDERLAND',
  skyTop: '#2E72C4',
  skyMid: '#68B4F0',
  skyHorizon: '#D8F2FF',
  celestialColor: '#FFF6B8',
  celestialType: 'sun',
  starAlpha: 0,
  cloudMain: '#FFFFFF',
  cloudShadow: '#BCE0F8',
  farMountain: '#4E7CB2',
  nearHill: '#7EAAD4',
  ruinColor: '#9AC0E0',
  ruinHighlight: '#F0F9FF',
  grassTop: '#F4FAFF',
  grassTrim: '#98D4F8',
  dirtMain: '#4A6888',
  dirtDark: '#263B56',
  dirtAccent: '#78A0C4',
};

export const CHRISTMAS_BIOME_PALETTE: BiomePalette = {
  name: "SANTA'S VILLAGE",
  skyTop: '#0B1A3C',
  skyMid: '#183566',
  skyHorizon: '#3A649E',
  celestialColor: '#FFF4C8',
  celestialType: 'moon',
  starAlpha: 0.8,
  cloudMain: '#E8F4FF',
  cloudShadow: '#88AED8',
  farMountain: '#24406E',
  nearHill: '#2C547C',
  ruinColor: '#8A2834',
  ruinHighlight: '#FFE084',
  grassTop: '#F4FAFF',
  grassTrim: '#98D4F8',
  dirtMain: '#5C3840',
  dirtDark: '#2E1A22',
  dirtAccent: '#A44852',
  weather: 'snow',
};

export const NEON_BIOME_PALETTE: BiomePalette = {
  name: 'NEON OVERDRIVE',
  skyTop: '#060318',
  skyMid: '#18083A',
  skyHorizon: '#480E68',
  celestialColor: '#FF2E97',
  celestialType: 'sunset',
  starAlpha: 0.9,
  cloudMain: '#541E8C',
  cloudShadow: '#260C48',
  farMountain: '#220E52',
  nearHill: '#150834',
  ruinColor: '#241458',
  ruinHighlight: '#00F5FF',
  grassTop: '#00F5FF',
  grassTrim: '#FF2E97',
  dirtMain: '#12082A',
  dirtDark: '#070314',
  dirtAccent: '#8C2BFF',
};

export const PLASTIC_BIOME_PALETTE: BiomePalette = {
  name: 'BRICK WORLD',
  skyTop: '#2684F0',
  skyMid: '#64B8FF',
  skyHorizon: '#C8ECFF',
  celestialColor: '#FFD618',
  celestialType: 'sun',
  starAlpha: 0,
  cloudMain: '#FFFFFF',
  cloudShadow: '#D4E4F4',
  farMountain: '#2874CC',
  nearHill: '#24A848',
  ruinColor: '#E02828',
  ruinHighlight: '#FFD618',
  grassTop: '#28B848',
  grassTrim: '#1A8432',
  dirtMain: '#D82A2A',
  dirtDark: '#8E1618',
  dirtAccent: '#FF5C54',
};

export function createDefaultWeatherSettings(): WeatherSettings {
  return {
    theme: 'classic',
    render3D: false,
    camera3D: 'diorama',
    timeOfDay: 'auto',
    source: 'biome',
    manualWeather: 'rain',
    weatherPhysicsEnabled: true,
    liveWeather: null,
    liveIsDay: null,
    locationName: '',
    temperatureC: null,
    windSpeedKmh: null,
    precipitationMm: null,
    latitude: null,
    longitude: null,
    lastSyncedAt: null,
  };
}

/**
 * Computes normalized night factor in [0, 1] where 0 = bright day, 0.5 = sunset/dawn, 1 = night.
 */
export function computeNightFactor(settings: WeatherSettings, elapsedSeconds: number): number {
  if (settings.timeOfDay === 'day') return 0;
  if (settings.timeOfDay === 'night') return 1;
  if (settings.source === 'live' && settings.liveIsDay !== null) {
    return settings.liveIsDay ? 0 : 1;
  }
  // Smooth 30-second Day -> Sunset -> Night -> Dawn cycle (3 cycles = 90s per level)
  return 0.5 - 0.5 * Math.cos((elapsedSeconds / DAY_NIGHT_CYCLE_SECONDS) * Math.PI * 2);
}

/**
 * Maps WMO Weather interpretation codes (Open-Meteo) to 6 weather regimes.
 */
export function mapWmoCodeToWeather(code: number, temperatureC?: number): WeatherCondition {
  if (code === 45 || code === 48) return 'fog';
  if (code >= 95 && code <= 99) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82)
  ) {
    return 'rain';
  }
  if (typeof temperatureC === 'number' && temperatureC >= 33 && code <= 2) {
    return 'heat';
  }
  return 'clear';
}

export function getWeatherEmoji(weather: WeatherCondition): string {
  switch (weather) {
    case 'snow':
      return '❄️';
    case 'rain':
      return '🌧️';
    case 'storm':
      return '⛈️';
    case 'fog':
      return '🌫️';
    case 'heat':
      return '🔥';
    default:
      return '☀️';
  }
}

export function getEffectiveWeather(settings: WeatherSettings): WeatherCondition | null {
  if (settings.source === 'manual') return settings.manualWeather;
  if (settings.source === 'live' && settings.liveWeather) return settings.liveWeather;
  if (settings.theme === 'winter' || settings.theme === 'christmas') return 'snow';
  return null;
}

async function fetchWithTimeout(url: string, signal?: AbortSignal, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function fetchLiveWeather(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<{
  weather: WeatherCondition;
  temperatureC: number;
  isDay: boolean;
  windSpeedKmh: number;
  precipitationMm: number;
}> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latitude.toFixed(4))}` +
    `&longitude=${encodeURIComponent(longitude.toFixed(4))}&current=weather_code,temperature_2m,is_day,wind_speed_10m,precipitation`;
  const res = await fetchWithTimeout(url, signal);
  if (!res.ok) {
    throw new Error(`Weather API error (${res.status})`);
  }
  const data = (await res.json()) as {
    current?: {
      weather_code?: number;
      temperature_2m?: number;
      is_day?: number;
      wind_speed_10m?: number;
      precipitation?: number;
    };
  };
  const code = typeof data.current?.weather_code === 'number' ? data.current.weather_code : 0;
  const temp = typeof data.current?.temperature_2m === 'number' ? Math.round(data.current.temperature_2m) : 0;
  const isDay = data.current?.is_day !== 0;
  const windSpeedKmh =
    typeof data.current?.wind_speed_10m === 'number' && Number.isFinite(data.current.wind_speed_10m)
      ? Math.round(data.current.wind_speed_10m)
      : 0;
  const precipitationMm =
    typeof data.current?.precipitation === 'number' && Number.isFinite(data.current.precipitation)
      ? Math.round(data.current.precipitation * 10) / 10
      : 0;
  return {
    weather: mapWmoCodeToWeather(code, temp),
    temperatureC: temp,
    isDay,
    windSpeedKmh,
    precipitationMm,
  };
}

export async function searchCity(query: string, signal?: AbortSignal): Promise<CitySearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=4&language=en&format=json`;
  const res = await fetchWithTimeout(url, signal);
  if (!res.ok) {
    throw new Error(`Geocoding API error (${res.status})`);
  }
  const data = (await res.json()) as {
    results?: Array<{
      name?: string;
      country_code?: string;
      latitude?: number;
      longitude?: number;
    }>;
  };
  if (!Array.isArray(data.results)) return [];
  return data.results
    .filter(
      (r): r is { name: string; country_code?: string; latitude: number; longitude: number } =>
        typeof r.name === 'string' && typeof r.latitude === 'number' && typeof r.longitude === 'number',
    )
    .map((r) => ({
      name: r.name,
      country: r.country_code ?? '',
      latitude: r.latitude,
      longitude: r.longitude,
    }));
}

export type DeviceLocationResult =
  | { ok: true; latitude: number; longitude: number }
  | { ok: false; reason: 'unsupported' | 'denied' | 'disabled' | 'unavailable'; message: string };

export async function detectDeviceLocation(): Promise<DeviceLocationResult> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Geolocation is not supported on this device. Pick a city below!',
    };
  }

  return new Promise<DeviceLocationResult>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          ok: true,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          resolve({
            ok: false,
            reason: 'denied',
            message: 'Location permission denied. Search or tap a city below!',
          });
        } else {
          resolve({
            ok: false,
            reason: 'unavailable',
            message: 'Could not determine location. Search or tap a city below!',
          });
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  });
}

export function loadWeatherSettings(): WeatherSettings {
  try {
    const raw = window.localStorage.getItem(WEATHER_STORAGE_KEY);
    if (!raw) return createDefaultWeatherSettings();
    const parsed = JSON.parse(raw) as Partial<WeatherSettings>;
    const def = createDefaultWeatherSettings();
    const validWeather = (v: unknown): v is WeatherCondition =>
      v === 'clear' || v === 'rain' || v === 'storm' || v === 'snow' || v === 'fog' || v === 'heat';
    return {
      theme:
        parsed.theme === 'christmas'
          ? 'christmas'
          : parsed.theme === 'winter'
            ? 'winter'
            : parsed.theme === 'neon'
              ? 'neon'
              : parsed.theme === 'plastic'
                ? 'plastic'
                : 'classic',
      render3D: typeof parsed.render3D === 'boolean' ? parsed.render3D : false,
      camera3D: parsed.camera3D === 'chase' ? 'chase' : 'diorama',
      timeOfDay:
        parsed.timeOfDay === 'day' || parsed.timeOfDay === 'night' ? parsed.timeOfDay : 'auto',
      source: parsed.source === 'live' || parsed.source === 'manual' ? parsed.source : 'biome',
      manualWeather: validWeather(parsed.manualWeather) ? parsed.manualWeather : def.manualWeather,
      weatherPhysicsEnabled:
        typeof parsed.weatherPhysicsEnabled === 'boolean' ? parsed.weatherPhysicsEnabled : true,
      liveWeather: validWeather(parsed.liveWeather) ? parsed.liveWeather : null,
      liveIsDay: typeof parsed.liveIsDay === 'boolean' ? parsed.liveIsDay : null,
      locationName: typeof parsed.locationName === 'string' ? parsed.locationName.slice(0, 32) : '',
      temperatureC:
        typeof parsed.temperatureC === 'number' && Number.isFinite(parsed.temperatureC)
          ? Math.round(parsed.temperatureC)
          : null,
      windSpeedKmh:
        typeof parsed.windSpeedKmh === 'number' && Number.isFinite(parsed.windSpeedKmh)
          ? Math.round(parsed.windSpeedKmh)
          : null,
      precipitationMm:
        typeof parsed.precipitationMm === 'number' && Number.isFinite(parsed.precipitationMm)
          ? Math.round(parsed.precipitationMm * 10) / 10
          : null,
      latitude:
        typeof parsed.latitude === 'number' && Number.isFinite(parsed.latitude) ? parsed.latitude : null,
      longitude:
        typeof parsed.longitude === 'number' && Number.isFinite(parsed.longitude) ? parsed.longitude : null,
      lastSyncedAt:
        typeof parsed.lastSyncedAt === 'number' && Number.isFinite(parsed.lastSyncedAt)
          ? parsed.lastSyncedAt
          : null,
    };
  } catch {
    return createDefaultWeatherSettings();
  }
}

export function saveWeatherSettings(settings: WeatherSettings): void {
  try {
    window.localStorage.setItem(WEATHER_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage failures
  }
}
