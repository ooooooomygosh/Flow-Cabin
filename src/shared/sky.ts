// What is asked of the weather service and how its answers are read: the same for the app, where the main process asks, and for the browser version.
// Open-Meteo wants no key and no name. It gets a point of a grid eleven kilometres wide, and the letters somebody types into the field for a town. Nothing else.

export interface SkyNow {
  /** When it was measured, epoch ms. */ at: number; temp: number;
  /** The weather in the numbers of the weather services (WMO 4677). */ code: number;
  /** Per cent, km/h, mm and cm an hour, and metres of snow on the ground. */ cloud: number; wind: number; wet: number; snow: number; depth: number;
}
export interface Town { name: string; /** Province and country, to tell one from the other. */ area: string; lat: number; lon: number; zone: string }

const FIELDS = 'temperature_2m,weather_code,cloud_cover,wind_speed_10m,precipitation,snowfall,snow_depth,is_day';
/** One tenth of a degree is as exact as anybody has to know it. */
export const rough = (v: number): number => Math.round(v * 10) / 10 || 0;
export const nowUrl = (lat: number, lon: number): string => `https://api.open-meteo.com/v1/forecast?latitude=${rough(lat)}&longitude=${rough(lon)}&current=${FIELDS}&timezone=UTC`;
export const townUrl = (q: string): string => `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(asked(q))}&count=8&language=zh&format=json`;
export const asked = (q: unknown): string => (typeof q === 'string' ? q.trim().slice(0, 40) : '');
export const onEarth = (lat: unknown, lon: unknown): boolean => typeof lat === 'number' && typeof lon === 'number' && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/** null: this is no weather. What is missing beside temperature and code counts as none of it. */
export function readNow(json: unknown): SkyNow | null {
  const c = (json as { current?: Record<string, unknown> } | null)?.current; if (!c || typeof c !== 'object') return null;
  const temp = num(c.temperature_2m), code = num(c.weather_code), at = typeof c.time === 'string' ? Date.parse(`${c.time}Z`) : NaN; if (temp === null || code === null || !Number.isFinite(at)) return null;
  const hour = 3600 / Math.max(60, num(c.interval) ?? 900); return { at, temp, code, cloud: num(c.cloud_cover) ?? 0, wind: num(c.wind_speed_10m) ?? 0, wet: (num(c.precipitation) ?? 0) * hour, snow: (num(c.snowfall) ?? 0) * hour, depth: num(c.snow_depth) ?? 0 };
}
export function readTowns(json: unknown): Town[] {
  const list = (json as { results?: unknown } | null)?.results; if (!Array.isArray(list)) return [];
  return list.flatMap((r: Record<string, unknown> | null) => {
    if (!r || typeof r.name !== 'string' || !onEarth(r.latitude, r.longitude) || typeof r.timezone !== 'string') return [];
    const area = [r.admin1, r.country].filter((x, i, a): x is string => typeof x === 'string' && x !== r.name && a.indexOf(x) === i).join(' · '); return [{ name: r.name.slice(0, 40), area: area.slice(0, 60), lat: r.latitude as number, lon: r.longitude as number, zone: r.timezone }];
  });
}
