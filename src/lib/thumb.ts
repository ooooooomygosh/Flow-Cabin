// Covers of the person's own files come from the shell, which also keeps small copies of them. A shelf full of whole pictures costs
// hundreds of megabytes; only the page of a record, its spine turned round and the room need those.
/** Rows show 36 pixels, sleeves about 200, and a fine screen wants twice that. */
export type Thumb = 96 | 384;
/** The address of a small copy. Pictures from elsewhere come in one size and keep their address. */
export const thumb = <T extends string | undefined>(src: T, px: Thumb): T => (src?.startsWith('cabin://art/') && !src.includes('?') ? `${src}?w=${px}` : src) as T;
