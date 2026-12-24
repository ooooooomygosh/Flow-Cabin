// A song or a record lies in many documents, and every page draws it as it is. One field of the wrong kind, a cover that is a number, would
// take the whole page down at every start. Here such a field is left out before anybody sees it; the song itself always stays.
const WORDS = ['album', 'albumId', 'cover', 'url', 'genre', 'label', 'about', 'released', 'tint'], COUNTS = ['duration', 'no', 'disc', 'year', 'gain', 'albumGain', 'peak', 'trackCount'];

export function mend<T>(v: T, depth = 0): T {
  if (!v || typeof v !== 'object' || depth > 7) return v;
  const o = v as Record<string, unknown>;
  if (typeof o.title === 'string' && Array.isArray(o.artists)) {
    for (const k of WORDS) if (k in o && typeof o[k] !== 'string') delete o[k];
    for (const k of COUNTS) if (k in o && !Number.isFinite(o[k])) delete o[k];
    const c = o.credit as { text?: unknown; url?: unknown } | null | undefined; if (c !== undefined && (typeof c?.text !== 'string' || typeof c.url !== 'string')) delete o.credit;
    if (o.ref !== undefined && (!o.ref || typeof o.ref !== 'object' || Array.isArray(o.ref))) delete o.ref;
  }
  for (const k in o) mend(o[k], depth + 1); return v;
}
