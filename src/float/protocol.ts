// What the main window tells the player and the words on the desktop, besides what it tells every small window (src/mini/protocol.ts), and what they ask of it.
import type { Lyrics } from '../lyrics/index.tsx';
import type { Repeat } from '../player/index.ts';
import type { Command, FromHost } from '../mini/protocol.ts';
import type { Light, SceneId, StyleId } from '../stage/types.ts';
import type { Wish } from '../stage/stage.ts';
import type { Floats, Small } from './shape.ts';

export interface Here { id: SceneId; style: StyleId; light: Light; wish: Pick<Wish, 'sky' | 'grey' | 'snow' | 'rain' | 'wind' | 'cloud' | 'fog' | 'thunder' | 'gold' | 'white' | 'writing' | 'busy' | 'sleepy' | 'travel'> }
export interface More {
  t: 'more'; volume: number; muted: boolean; shuffle: boolean; repeat: Repeat; loading: boolean; floats: Floats;
  /** The place in the cabin where one sits, and how it looks there now. */ here: Here;
}
/** All the words of a song at once, with how they are to be read. */
export interface Sheet { t: 'sheet'; trackId: string | null; status: 'idle' | 'loading' | 'ok' | 'none' | 'instrumental'; failed: boolean; data: Lyrics | null; offset: number; font: 'serif' | 'sans'; translation: boolean; roman: boolean }
export interface Row { /** Its place in the queue, which is what one asks for. */ at: number; id: string; title: string; artist: string; album?: string; cover?: string }
export interface Next { t: 'next'; now: number; rows: Row[]; /** So many more come after the last of them. */ more: number }
export type ToFloat = FromHost | More | Sheet | Next;

export type FloatCommand = Command | 'shuffle' | 'repeat' | 'volume' | 'mute' | 'jump' | 'find' | 'again-words' | 'translate';
export type FromFloat = ({ t: 'hello' } | { t: 'ping' } | { t: 'gone' } | { t: 'do'; what: FloatCommand; at?: number } | { t: 'floats'; set: Partial<Floats> }) & { who: Small };

/** How many of the songs that come go over. */
export const AHEAD = 60;
export const REPEAT_WORD: Record<Repeat, string> = { off: '放完就停', all: '整列循环', one: '单曲循环' };
