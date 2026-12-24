// The record shelf: local files, built-in albums, online sources, hearts and own playlists.
import './library.css';
import './wall.css';
import { dress, player } from '../player/index.ts';
import { initLibrary as start, library } from './store.ts';
import { initTones } from './tones.ts';

export { library, atHand, toggleHeart, useHearted, toggleShelf, useKept, addToPlaylist, createPlaylist, openAlbum, rescan, owned, HEARTS, type LibraryState, type OwnPlaylist } from './store.ts';
export { addFiles, addFolder } from './arrive.ts';
/** Standard menu entries for a track, shared by every list. */
export { trackMenu, albumMenu, toAlbum, toArtist, playRecord } from './actions.ts';
export { LibraryPage } from './LibraryPage.tsx';
export { AlbumPage } from './AlbumPage.tsx';
export { PlaylistPage } from './PlaylistPage.tsx';
/** The upcoming tracks, opened beside the scene from the glass. */
export { QueuePanel } from './QueuePanel.tsx';

export async function initLibrary(): Promise<void> { initTones(); await start(); sleeves(); library.subscribe((s, p) => { if (s.local !== p.local && !s.local.scanning) sleeves(); }); }
/** The queue is saved without its largest sleeves. They stand on the shelf. */
function sleeves(): void { if (!player.get().queue.some((t) => t.source === 'local' && !t.cover)) return; const by = new Map(library.get().local.tracks.map((t) => [t.id, t.cover])); dress((t) => by.get(t.id)); }
