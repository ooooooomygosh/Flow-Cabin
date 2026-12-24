export function mmss(sec: number | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return '--:--';
  const s = Math.max(0, Math.floor(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`;
}
/** 74 → 1 小时 14 分 */
export function minutes(min: number): string {
  const m = Math.round(min); if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60), r = m % 60; return r ? `${h} 小时 ${r} 分` : `${h} 小时`;
}
export const names = (a: string[] | undefined) => (a?.length ? a.join(' / ') : '未知歌手');
/** Local calendar day, YYYY-MM-DD. */
export function dayKey(t: number | Date = Date.now()): string { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
export function dayTitle(key: string): string { const [y, m, d] = key.split('-').map(Number); return `${m} 月 ${d} 日 星期${WEEK[new Date(y, m - 1, d).getDay()]}`; }
