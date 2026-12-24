// Pictures for a canvas, decoded beside the main thread. An <img>, also a decoded one, is decoded once more by the first drawImage,
// in the middle of a frame: 35 to 45 ms for a whole room.
export async function painting(url: string): Promise<ImageBitmap> { const r = await fetch(url); if (!r.ok) throw new Error(`${url} ${r.status}`); return createImageBitmap(await r.blob()); }

/** By address, for what paints every frame: null while one is on its way. The last `most` that were used stay. */
export function pictures(most: number): (url: string | undefined) => ImageBitmap | null {
  const kept = new Map<string, ImageBitmap | null>(); return (url) => {
    if (!url) return null; const had = kept.get(url); if (had) { kept.delete(url); kept.set(url, had); } if (had !== undefined) return had; kept.set(url, null);
    void painting(url).then((b) => { kept.set(url, b); for (const [u, x] of kept) if (kept.size > most && x && x !== b) { x.close(); kept.delete(u); } }, () => setTimeout(() => kept.delete(url), 3000)); return null;
  };
}
