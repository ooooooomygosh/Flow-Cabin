// Which writing system a piece of text uses. Decides spacing, line breaks and which track is a romanisation.

const HAN = '\\u2e80-\\u2fdf\\u3005\\u3007\\u3021-\\u3029\\u3038-\\u303b\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff\\u{20000}-\\u{3ffff}';
const KANA = '\\u3040-\\u30ff\\u31f0-\\u31ff\\uff66-\\uff9f';
const CJK_RE = new RegExp(`[${HAN}${KANA}]`, 'u'), KANA_RE = new RegExp(`[${KANA}]`, 'u');
const HANGUL_RE = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/, RTL_RE = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;

/** Han or kana: scripts that write without spaces and may break after any character. */
export const isCJK = (s: string) => CJK_RE.test(s);
export const hasKana = (s: string) => KANA_RE.test(s);
export const hasHangul = (s: string) => HANGUL_RE.test(s);
export const isRTL = (s: string) => RTL_RE.test(s);
export const isLatin = (s: string) => /[a-z\u00c0-\u024f\u1e00-\u1eff]/i.test(s) && !isCJK(s) && !hasHangul(s) && !isRTL(s);

const SYLLABLE = /^(?:(?:[kgsztdnhbpmyrwjfv]|[knhmrgbp]y|sh|ch|ts|dz|j)?[aiueoāīūēōâîûêô]{1,2}|n|m|(?<=[aiueoāīūēō])(?:kk|ss|tt|pp|cch|ssh|tts|tch)[aiueoy]+)+$/;
/** Whether Latin text reads as romanised Japanese and not as English. */
export function isRomaji(s: string): boolean {
  const w = s.toLowerCase().normalize('NFC').replace(/['’\-]/g, '').match(/[a-zāīūēōâîûêô]+/g);
  if (!w?.length) return false;
  return w.filter((x) => SYLLABLE.test(x)).length / w.length >= .8;
}
