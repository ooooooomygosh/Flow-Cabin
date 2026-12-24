// Reading other people's JSON without trusting its shape.
export type Dict = Record<string, unknown>;

export const obj = (v: unknown): Dict => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Dict) : {});
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const str = (v: unknown): string => (v === null || v === undefined || typeof v === 'object' ? '' : String(v).trim());
export const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export function parse(text: string): Dict {
  try { return obj(JSON.parse(text.trim().replace(/^\w+\(([\s\S]*)\);?$/, '$1'))); } catch { return {}; }
}

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const unescapeHtml = (s: string): string =>
  s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w{2,6}));/gi, (all, hex: string, dec: string, name: string) => {
    if (name) return ENTITY[name.toLowerCase()] ?? all;
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
  });

/** Album notes arrive with stray HTML, entities and runs of blank lines. */
export function plainText(v: unknown): string | undefined {
  const text = unescapeHtml(str(v).replace(/<br\s*\/?\s*>|<\/p\s*>/gi, '\n').replace(/<[^>]+>/g, ''))
    .replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return text || undefined;
}
