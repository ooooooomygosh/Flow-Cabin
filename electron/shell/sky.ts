// Asks for the weather. The page may not reach the network itself, so it asks here, and all that leaves the house is a point rounded to eleven kilometres or the name of a town somebody has typed.
import { nowUrl, onEarth, asked, readNow, readTowns, rough, townUrl, type SkyNow, type Town } from '../../src/shared/sky.ts';

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;
const LONG = 10_000, MOST = 64 * 1024, FRESH = 5 * 60_000;
/** Nobody has to know which program or which version asks. */
const HEADERS = { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' };

export function createSky(o: { fetch: Fetch; now?: () => number }) {
  const clock = o.now ?? Date.now, kept = new Map<string, { at: number; sky: SkyNow }>(), towns = new Map<string, Town[]>();
  async function get(url: string): Promise<unknown> {
    const res = await o.fetch(url, { headers: HEADERS, credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(LONG) }); if (!res.ok) { void res.body?.cancel().catch(() => {}); return null; }
    const text = await res.text(); return text.length > MOST ? null : JSON.parse(text);
  }
  return {
    /** null when it cannot be had now. Asked again within five minutes it answers from memory: two windows are one question. */
    async now(p: { lat: number; lon: number } | null): Promise<SkyNow | null> {
      if (!p || !onEarth(p.lat, p.lon)) return null; const key = `${rough(p.lat)},${rough(p.lon)}`, had = kept.get(key); if (had && clock() - had.at < FRESH && clock() >= had.at) return had.sky;
      try { const sky = readNow(await get(nowUrl(p.lat, p.lon))); if (sky) { if (kept.size > 20) kept.clear(); kept.set(key, { at: clock(), sky }); } return sky; } catch { return null; }
    },
    /** null: no network. An empty list: there is no such town. */
    async places(q: string): Promise<Town[] | null> {
      const name = asked(q); if (name.length < 1) return []; const had = towns.get(name); if (had) return had;
      try { const json = await get(townUrl(name)); if (!json) return null; const list = readTowns(json); if (towns.size > 60) towns.clear(); towns.set(name, list); return list; } catch { return null; }
    },
  };
}
