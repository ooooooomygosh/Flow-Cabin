// The vocabulary every part of the cabin shares. Electron and the page both import this file.
import type { SkyNow, Town } from './sky.ts';

export type OnlineSource = 'qq' | 'netease';
export type SourceId = 'cabin' | 'local' | OnlineSource;

export interface Track {
  /** Globally unique: `cabin:…`, `local:…`, `qq:<mid>`, `netease:<id>`. */
  id: string;
  source: SourceId;
  title: string;
  artists: string[];
  album?: string;
  /** Album.id of the album this track belongs to. */
  albumId?: string;
  /** Ready to use in <img src>. Online covers come through cabin://img so they can be read by a canvas. */
  cover?: string;
  /** Seconds. */
  duration?: number;
  no?: number;
  disc?: number;
  year?: number;
  genre?: string;
  /** Track and album loudness correction in dB, when the file carries ReplayGain. */
  gain?: number;
  albumGain?: number;
  peak?: number;
  /** cabin only: the file can be played from here directly. */
  url?: string;
  /** Opaque data the source needs again later (media mid, fee flags…). Must survive JSON. */
  ref?: Record<string, string | number | boolean>;
  /** false when the source already told us this cannot be played with the current account. */
  playable?: boolean;
}

export interface Album {
  id: string;
  source: SourceId;
  title: string;
  artists: string[];
  cover?: string;
  year?: number;
  /** YYYY-MM-DD when known. */
  released?: string;
  label?: string;
  about?: string;
  /** Nobody sings on it: said by the index of the built-in records. */
  instrumental?: boolean;
  trackCount?: number;
  /** Present once the album has been opened. Sorted by disc and number. */
  tracks?: Track[];
  /** Licence line that must be shown with built-in music. */
  credit?: { text: string; url: string };
}

export interface Playlist {
  id: string;
  source: SourceId;
  title: string;
  cover?: string;
  trackCount?: number;
  tracks?: Track[];
}

export interface LibrarySnapshot {
  folders: string[];
  tracks: Track[];
  albums: Album[];
  scanning: boolean;
  /** Folders that cannot be reached now: a drive that is not plugged in, or a folder that has another name. */
  missing?: string[];
  /** Files read / found while a scan is running. */
  progress?: { done: number; total: number };
}

export interface Account {
  source: OnlineSource;
  signedIn: boolean;
  name?: string;
  avatar?: string;
  vip?: boolean;
  /** The saved login has expired and the user has to sign in again. */
  expired?: boolean;
}

export type SearchKind = 'album' | 'track';
export interface SearchPage {
  albums: Album[];
  tracks: Track[];
  more: boolean;
}

export type Quality = 'standard' | 'high' | 'lossless';

export interface Playable {
  url: string;
  quality?: string;
  /** Only the first N seconds are available with this account. */
  trialSeconds?: number;
  /** A preview is cut from the middle: its first second is this second of the song. */
  trialFrom?: number;
  /** Loudness correction in dB and peak, when the service only tells them with the address. */
  gain?: number; peak?: number;
}

/** Error codes shown to the user in plain words by the page. */
export type MusicErrorCode = 'login' | 'vip' | 'region' | 'gone' | 'busy' | 'offline' | 'unsupported' | 'unknown';

/** Raw lyrics as found. Parsing happens in the page (src/lyrics/parse.ts). */
export interface RawLyrics {
  format: 'lrc' | 'yrc' | 'qrc' | 'ttml' | 'plain' | 'instrumental';
  text: string;
  translation?: string;
  roman?: string;
  /** Where it came from, shown to the user: 内嵌 / 同名文件 / QQ 音乐 / 网易云 / LRCLIB / AMLL … */
  from: string;
}

export interface LyricCandidate extends RawLyrics {
  title: string;
  artist: string;
  album?: string;
  duration?: number;
}

export interface NowPlaying {
  title: string;
  artist: string;
  album?: string;
  cover?: string;
  playing: boolean;
  line?: string;
  focus?: string;
}

export type MediaCommand = 'toggle' | 'next' | 'prev' | 'play' | 'pause' | 'show' | 'mini' | 'focus' | 'heart';

export interface BackupInfo { id: string; at: number; bytes: number; reason: 'daily' | 'upgrade' | 'before-restore' | 'v3' }

export interface UpdateState {
  status: 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready' | 'error';
  version?: string;
  notes?: string;
  progress?: number;
  message?: string;
}

/** How often something was pressed since the last time, anywhere on the computer. Which key it was, nobody knows. */
export interface Presses { keys: number; clicks: number }

/** Everything the page may ask of the machine. The web build has its own implementation. */
export interface Bridge {
  platform: 'mac' | 'win' | 'linux' | 'web';
  version: string;
  store: {
    /** All saved documents by key. Called once at start. */
    load(): Promise<Record<string, unknown>>;
    save(key: string, value: unknown): Promise<void>;
    backups(): Promise<BackupInfo[]>;
    restore(id: string): Promise<void>;
    /** Native save / open dialogs. Resolve to false when cancelled. */
    /** `photos` go into the file as they are, beside the documents (src/settings/photos.ts). */
    exportAll(photos?: unknown[]): Promise<boolean>;
    /** The documents are replaced when this resolves. The photos of the file are still to be put in, before the page starts over. */
    importAll(): Promise<false | { photos?: unknown[] }>;
  };
  library: {
    get(): Promise<LibrarySnapshot>;
    addFolder(): Promise<LibrarySnapshot | null>;
    /** Files or folders dropped on the window. */
    addDropped(files: File[]): Promise<LibrarySnapshot | null>;
    /** Desktop only. The songs behind files or folders that were dropped, whether they are new or not. A scan is waited for until it has found some. */
    songsIn?(files: File[]): Promise<string[]>;
    removeFolder(path: string): Promise<LibrarySnapshot>;
    /** Desktop only. Asks where a missing folder is now; its songs keep their hearts and places. null when nothing was picked. */
    moveFolder?(path: string): Promise<LibrarySnapshot | null>;
    rescan(): Promise<LibrarySnapshot>;
    onChange(cb: (s: LibrarySnapshot) => void): () => void;
    reveal(trackId: string): void;
  };
  music: {
    /** Empty in the web build: online sources need the desktop app. */
    sources: OnlineSource[];
    accounts(): Promise<Account[]>;
    login(source: OnlineSource): Promise<Account>;
    logout(source: OnlineSource): Promise<Account>;
    /** `page` counts from 0. */
    search(source: OnlineSource, kind: SearchKind, query: string, page: number): Promise<SearchPage>;
    album(id: string): Promise<Album>;
    playlist(id: string): Promise<Playlist>;
    /** The signed-in user's collected albums and playlists. */
    mine(source: OnlineSource): Promise<{ albums: Album[]; playlists: Playlist[] }>;
    /** Local and built-in tracks resolve too. Rejects with an Error whose `code` is a MusicErrorCode. */
    resolve(track: Track, quality: Quality): Promise<Playable>;
    lyrics(track: Track): Promise<RawLyrics | null>;
    lyricCandidates(track: Track, query: string): Promise<LyricCandidate[]>;
  };
  window: {
    /** Opens or closes the small always-on-top window. */
    mini(open: boolean): void;
    isMini: boolean;
    /** Which of the windows on the desktop this page is, if it is one: the player, or the words of the song (src/float). */
    self?: 'player' | 'words';
    /** Opens or closes one of these. */
    float(which: 'player' | 'words', open: boolean): void;
    /** The player only: whether it stays on top of all other windows. */
    pin(on: boolean): void;
    /** The small windows only: moves one, or gives it another size: the animals around the middle of their lower edge, the others from the upper left corner. Screen pixels. `slow`: it may take a moment to get there. */
    /** `grab`: a hand takes the window; from then on `dx` and `dy` say how far it has gone. Only the shell knows for sure where a window lies: on Windows a page counts an edge that nobody sees. */
    place(p: { x?: number; y?: number; width?: number; height?: number; slow?: boolean; grab?: boolean; dx?: number; dy?: number }): void;
    /** The animals and the words only: whether presses go through to what lies below. */
    through(on: boolean): void;
    /** The animals and the words only: the pointer in window pixels, wherever on the screen it is. */
    onPointer(cb: (p: { x: number; y: number }) => void): () => void;
    /** The small window only: somebody types or clicks, in whatever program. The first press comes at once, the next ones every 16 ms at most. */
    onKeys(cb: (p: Presses) => void): () => void;
    fullscreen(on?: boolean): void;
    minimize(): void;
    maximize(): void;
    close(): void;
    show(): void;
    /** Hidden or minimised windows stop drawing. */
    onVisible(cb: (visible: boolean) => void): () => void;
    onFullscreen(cb: (on: boolean) => void): () => void;
  };
  /** The weather out there (Open-Meteo). What leaves the computer is a point rounded to eleven kilometres, or the name somebody typed. */
  sky: {
    /** null when it cannot be had now. */
    now(p: { lat: number; lon: number }): Promise<SkyNow | null>;
    /** Towns by name, in Chinese or in their own letters. null when nobody could be asked. */
    places(q: string): Promise<Town[] | null>;
  };
  media: {
    /** Media keys, tray, dock menu. */
    onCommand(cb: (c: MediaCommand) => void): () => void;
    nowPlaying(n: NowPlaying | null): void;
  };
  app: {
    openExternal(url: string): void;
    autostart(on?: boolean): Promise<boolean>;
    update: {
      state(): Promise<UpdateState>;
      check(): Promise<UpdateState>;
      install(): Promise<void>;
      onState(cb: (s: UpdateState) => void): () => void;
    };
    /** Tell the shell the first frame is on screen, so an update can be confirmed. */
    ready(): void;
    /** Notification at the end of a focus session. */
    notify(title: string, body: string): void;
  };
}
