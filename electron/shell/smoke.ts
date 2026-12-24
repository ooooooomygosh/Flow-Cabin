// CABIN_SMOKE=1: the real app with a throw-away data folder and nothing on screen. Every door of the bridge is knocked on once.
import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import type { Keys } from './keys.ts';
import type { Windows } from './windows.ts';

export interface SmokeOptions { windows: Windows; keys: Keys; daily(): void; dir: string; settled(): boolean; leave(): void }
type Check = { name: string; ok: boolean; ms: number; got?: unknown };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(what: string, fn: () => T | Promise<T>, ms = 20_000): Promise<T> {
  for (const end = Date.now() + ms; ;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error(`waited too long for ${what}`); await wait(100); }
}

/** Runs in the page. Each entry must hold; what it returns goes into the report. */
const PAGE: Record<string, string> = {
  'only the bridge is exposed': `typeof require === 'undefined' && typeof process === 'undefined' && window.cabin.window.isMini === false && ['mac', 'win', 'linux'].includes(cabin.platform) && cabin.version`,
  'the bridge cannot be replaced': `(() => { try { window.cabin = 1; } catch {} return typeof cabin === 'object'; })()`,
  'store.load': `cabin.store.load().then((d) => typeof d === 'object' && Object.keys(d))`,
  'store.save': `cabin.store.save('smoke', { a: 1, 中: '文' }).then(() => cabin.store.load()).then((d) => d.smoke.a === 1 && d.smoke.中 === '文')`,
  'store.save refuses a bad key': `cabin.store.save('../x', 1).then(() => false, (e) => e instanceof Error && e.message)`,
  'store.backups': `cabin.store.backups().then((l) => Array.isArray(l) && l.length >= 1 && l)`,
  'store.exportAll cancelled': `cabin.store.exportAll().then((v) => v === false)`,
  'store.importAll cancelled': `cabin.store.importAll().then((v) => v === false)`,
  'library.get': `cabin.library.get().then((s) => Array.isArray(s.tracks) && s.albums.every((a) => Array.isArray(a.tracks)) && [s.tracks.length, s.scanning])`,
  'library.addFolder answers at once': `(async () => { const t = performance.now(), s = await cabin.library.addFolder(); return s.folders.length === 1 && Math.round(performance.now() - t) + ' ms'; })()`,
  'library.onChange brings the songs': `new Promise((ok) => { const see = (s) => { if (s.tracks.length && !s.scanning) { off(); ok(s.albums.map((a) => [a.title, a.artists, a.tracks.length, a.cover, a.tracks[0] === s.tracks.find((t) => t.id === a.tracks[0].id)])); } }; const off = cabin.library.onChange(see); cabin.library.rescan().then(see); })`,
  'library.addDropped with nothing usable': `cabin.library.addDropped([new File(['x'], 'x.mp3')]).then((v) => v === null)`,
  'library.reveal': `(cabin.library.reveal('local:nope'), true)`,
  'a local song streams by range': `(async () => { const t = (await cabin.library.get()).tracks[0], p = await cabin.music.resolve(t, 'high'), r = await fetch(p.url, { headers: { Range: 'bytes=4-7' } }), b = new Uint8Array(await r.arrayBuffer()), h = await fetch(p.url, { method: 'HEAD' }); return r.status === 206 && b.length === 4 && [p.url.slice(0, 14), r.headers.get('content-range'), r.headers.get('content-type'), String.fromCharCode(...b), h.headers.get('content-length')]; })()`,
  'a local song plays': `(async () => { const t = (await cabin.library.get()).tracks[0], p = await cabin.music.resolve(t, 'high'), a = new Audio(p.url); a.crossOrigin = 'anonymous'; await a.play(); await new Promise((r) => setTimeout(r, 700)); const at = a.currentTime; a.currentTime = Math.max(0, a.duration - .4); await new Promise((r) => a.addEventListener('seeked', r, { once: true })); a.pause(); return at > .2 && [at, a.duration]; })()`,
  'the sound reaches Web Audio': `(async () => { const t = (await cabin.library.get()).tracks[0], p = await cabin.music.resolve(t, 'high'), c = new AudioContext(), a = new Audio(); a.crossOrigin = 'anonymous'; a.src = p.url; const n = c.createAnalyser(); c.createMediaElementSource(a).connect(n); await a.play(); await new Promise((r) => setTimeout(r, 600)); const d = new Float32Array(n.fftSize); n.getFloatTimeDomainData(d); a.pause(); await c.close(); return Math.max(...d.map(Math.abs)) > .001 && Math.max(...d.map(Math.abs)); })()`,
  'built-in music streams by range': `(async () => { const s = await (await fetch('./music/index.json')).text(), u = /"url":\\s*"(\\.[^"]+)"/.exec(s)?.[1], r = await fetch(u, { headers: { Range: 'bytes=0-3' } }); return r.status === 206 && (await r.text()) === 'OggS' && r.headers.get('content-range'); })()`,
  'library.removeFolder': `(async () => { const s = await cabin.library.get(), n = await cabin.library.removeFolder(s.folders[0]); return n.tracks.length === 0 && n.folders.length === 0; })()`,
  'music.sources': `cabin.music.sources.join() === 'qq,netease'`,
  'music.accounts': `cabin.music.accounts().then((l) => l.length === 2 && l.every((a) => a.signedIn === false) && l)`,
  'music.logout': `cabin.music.logout('qq').then((a) => a.signedIn === false)`,
  ...Object.fromEntries(([['search', `'netease', 'album', 'x', 0`], ['album', `'netease:album:1'`], ['playlist', `'netease:playlist:1'`], ['mine', `'netease'`], ['resolve', `{ id: 'netease:1', source: 'netease', title: 'x', artists: ['y'] }, 'high'`], ['lyricCandidates', `{ id: 'netease:1', source: 'netease', title: 'x', artists: ['y'] }, 'x'`]] as const).map(([m, a]) => [`music.${m} without a network fails with a code`, `cabin.music.${m}(${a}).then((v) => Array.isArray(v) && 'empty', (e) => e instanceof Error && typeof e.code === 'string' && e.code)`])),
  'music.lyrics without a network': `cabin.music.lyrics({ id: 'netease:1', source: 'netease', title: 'x', artists: ['y'] }).then((v) => v === null && 'none', (e) => e.code)`,
  'window calls are taken': `(cabin.window.fullscreen(), cabin.window.minimize(), cabin.window.maximize(), cabin.window.close(), cabin.window.show(), true)`,
  'window.onVisible and onFullscreen': `(cabin.window.onVisible(() => {})(), cabin.window.onFullscreen(() => {})(), true)`,
  'media.nowPlaying': `(cabin.media.nowPlaying({ title: '一首歌', artist: '某人', playing: true }), true)`,
  'app.autostart': `cabin.app.autostart().then((v) => v === false)`,
  'app.update': `cabin.app.update.state().then(async (s) => s.status === 'idle' && (await cabin.app.update.check()).message)`,
  'app.update.install': `cabin.app.update.install().then(() => true)`,
  'app.openExternal and notify': `(cabin.app.openExternal('https://github.com'), cabin.app.notify('a', 'b'), true)`,
  'showData': `(cabin.showData(), true)`,
  'fonts load': `document.fonts.ready.then(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family).join() || 'none asked for')`,
  'files outside dist stay closed': `Promise.all(['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/%2e%2e%5cpackage.json', '/dist-electron/main.cjs'].map((p) => fetch('cabin://app' + p).then((r) => r.status))).then((l) => l.every((s) => s === 404) && l)`,
  'unknown media is a 404': `fetch('cabin://media/0123456789abcdef').then((r) => r.status === 404)`,
  'covers only from known hosts': `fetch('cabin://img/?u=' + encodeURIComponent('https://example.com/a.jpg')).then((r) => r.status === 403)`,
  'the page cannot reach other hosts': `new Promise((ok) => { addEventListener('securitypolicyviolation', (e) => ok(e.effectiveDirective), { once: true }); fetch('https://example.com/').catch(() => {}); setTimeout(() => ok(false), 3000); })`,
  'no inline script, no eval': `(() => { try { new Function('return 1')(); return false; } catch { return true; } })()`,
  'no new windows': `window.open('https://example.com') === null`,
  'outputs can be told apart': `navigator.mediaDevices.enumerateDevices().then((l) => { const o = l.filter((d) => d.kind === 'audiooutput'); return o.some((d) => d.groupId) && o.length; })`,
  'the microphone is not asked for': `navigator.mediaDevices.getUserMedia({ audio: true }).then(() => false, (e) => e.name === 'NotAllowedError')`,
  'no permissions': `navigator.permissions.query({ name: 'geolocation' }).then((p) => p.state === 'denied')`,
};

export async function runSmoke(o: SmokeOptions): Promise<void> {
  const out = process.env.CABIN_SMOKE_OUT || o.dir, checks: Check[] = [], messages: string[] = []; let fatal = '';
  const check = async (name: string, fn: () => unknown) => {
    const t = Date.now(); let ok = false, got: unknown;
    try { got = await Promise.race([Promise.resolve(fn()), wait(20_000).then(() => { throw new Error('no answer in 20 s'); })]); ok = !!got; } catch (e) { got = String((e as Error).message ?? e); }
    checks.push({ name, ok, ms: Date.now() - t, ...(got !== true && { got }) });
  };
  const shot = async (w: Electron.BrowserWindow, name: string) => { const img = await w.webContents.capturePage(undefined, { stayHidden: true }); if (img.isEmpty()) return false; fs.writeFileSync(path.join(out, name), img.toPNG()); return img.getSize(); };
  /** How bright the middle of the window is and how much it varies: a black or an even one is a scene that was not painted. */
  const light = async (w: Electron.BrowserWindow): Promise<[number, number]> => {
    const img = await w.webContents.capturePage(undefined, { stayHidden: true }), { width, height } = img.getSize(), px = img.toBitmap(), l: number[] = [];
    for (let y = Math.round(height * .15); y < height * .8; y += 7) for (let x = Math.round(width * .1); x < width * .9; x += 7) { const i = (y * width + x) * 4; l.push((px[i] + px[i + 1] * 2 + px[i + 2]) / 4); }
    const mean = l.reduce((a, b) => a + b, 0) / l.length; return [Math.round(mean), Math.round(Math.sqrt(l.reduce((a, b) => a + (b - mean) ** 2, 0) / l.length))];
  };
  const painted = (what: string, w: Electron.BrowserWindow) => until(what, async () => { const v = await light(w); return v[0] > 12 && v[1] > 12 && v; });
  const pauses = monitorEventLoopDelay({ resolution: 10 }); pauses.enable(); // how long the window may have waited for this process
  try {
    fs.mkdirSync(out, { recursive: true });
    const w = o.windows.main()!, c = w.webContents;
    c.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') messages.push(`${e.level}: ${e.message.slice(0, 300)}`); });
    await check('the page mounts', () => until('the page', () => c.executeJavaScript(`(document.getElementById('root')?.childElementCount ?? 0) > 0 && document.getElementById('root').innerText.trim().length`)));
    await check('app.ready arrives', () => until('app.ready', o.settled));
    await check('headers', async () => { const r = await c.executeJavaScript(`fetch('cabin://app/index.html').then((r) => [r.status, r.headers.get('content-type'), r.headers.get('content-security-policy')])`) as [number, string, string]; return r[0] === 200 && r[2]?.includes("default-src 'self'") && r; });
    await check('the first picture stands there', () => painted('the first picture', w));
    for (const [name, code] of Object.entries(PAGE)) { await check(name, () => c.executeJavaScript(code, true)); if (name === 'store.save') o.daily(); }
    pauses.disable(); // the pictures below are encoded in this process and would count

    await check('commands reach the page', async () => { const p = c.executeJavaScript(`new Promise((ok) => cabin.media.onCommand(ok))`) as Promise<string>; await wait(100); c.send('cabin:event', 'command', '"heart"'); return (await p) === 'heart'; });
    await check('the page knows when it is hidden', async () => {
      const p = c.executeJavaScript(`new Promise((ok) => { const l = [document.hidden]; document.addEventListener('visibilitychange', () => { l.push(document.hidden, document.visibilityState); if (l.length === 5) ok(l.join()); }); })`) as Promise<string>;
      await wait(100); for (const v of [false, true]) c.send('cabin:event', 'visible', String(v)); return (await p) === 'false,true,hidden,false,visible';
    });
    await check('the shell can say something', async () => {
      const p = c.executeJavaScript(`new Promise((ok) => addEventListener('cabin:say', (e) => ok([e.detail.text, e.detail.action?.label, typeof e.detail.action?.run].join()), { once: true }))`) as Promise<string>;
      await wait(100); c.send('cabin:event', 'say', JSON.stringify({ text: '一句话', action: { label: '看看', call: 'app.showWritten' } })); return (await p) === '一句话,看看,function';
    });
    await check('navigation is refused', async () => { await c.executeJavaScript(`location.href = 'https://example.com/'; true`); await wait(300); return c.getURL().startsWith('cabin://app/') && c.getURL(); });
    await check('the small window', async () => {
      await c.executeJavaScript('cabin.window.mini(true)'); const m = (await until('the small window', () => o.windows.mini()))!;
      await until('its page', () => m.webContents.executeJavaScript(`(document.getElementById('root')?.childElementCount ?? 0) > 0 && cabin.window.isMini`)); await wait(800);
      await m.webContents.executeJavaScript('cabin.window.place({ x: 200, y: 200 }), cabin.window.through(true), cabin.window.through(false), true'); const t = Date.now(), chip = await m.webContents.executeJavaScript(`!!document.createElement('canvas').getContext('webgl2')`);
      // The animal itself, above the card it sits on: the card alone is no animal. Where the processor has to draw, its pictures take a few seconds to come; where nothing can, there is only the card.
      // A window that nobody has seen yet may still be one flat colour in its first picture on Windows, so clear corners are waited for as well.
      let corner = 0; const drawn = !chip ? 'nothing can draw here' : await until('a pet that is drawn', async () => {
        const at = await m.webContents.executeJavaScript(`(() => { const c = document.querySelector('.pets > canvas')?.getBoundingClientRect(), n = document.querySelector('.mini')?.getBoundingClientRect(); return c && n && [c.left + c.width * .3, c.top, c.right - c.width * .3, Math.min(c.bottom, n.top) - 6, innerWidth]; })()`) as number[] | undefined; if (!at) return 0;
        const img = await m.webContents.capturePage(undefined, { stayHidden: true }), { width, height } = img.getSize(), px = img.toBitmap(), [l, top, r, b] = at.map((v) => Math.round(v * width / at[4])); let seen = 0, all = 0;
        for (let y = Math.max(0, top); y < Math.min(height, b); y += 3) for (let x = Math.max(0, l); x < Math.min(width, r); x += 3) { all++; if (px[(y * width + x) * 4 + 3] > 200) seen++; }
        corner = Math.max(px[3], px[(width - 1) * 4 + 3]); return corner <= 3 && all > 0 && seen / all > .2 && Math.round(seen / all * 100);
      }, 15_000).catch((e: Error) => { throw corner > 3 ? new Error(`the corners are not clear: ${corner}`) : e; });
      return { drawn, after: Date.now() - t, size: m.getSize(), at: m.getPosition(), top: m.isAlwaysOnTop(), everywhere: m.isVisibleOnAllWorkspaces(), shown: m.isVisible(), shot: await shot(m, 'mini.png') };
    });
    await check('the player on the desktop', async () => {
      await c.executeJavaScript(`cabin.window.float('player', true)`); const m = (await until('the player', () => o.windows.float('player')))!, page = <T>(code: string) => m.webContents.executeJavaScript(code) as Promise<T>;
      await until('its page', () => page(`cabin.window.self === 'player' && !!document.querySelector('.pl')`)); const small = m.getSize(), t = Date.now();
      // A cover has many colours. One flat colour is the window before anything stands in it.
      const colours = await until('the cover', async () => { const px = (await m.webContents.capturePage(undefined, { stayHidden: true })).toBitmap(), seen = new Set<number>(); for (let i = 0; i + 4 <= px.length; i += 4 * 997) seen.add(px.readUInt32LE(i)); return seen.size > 24 && seen.size; }, 9000).catch(async () => { await shot(m, 'player.png'); throw new Error(`no cover on it: ${await page<string>(`JSON.stringify([document.visibilityState, document.querySelector('.pl')?.className, [...document.querySelectorAll('.pl img')].map((i) => [i.currentSrc.slice(0, 80), i.complete, i.naturalWidth, i.className, i.loading])])`)}`); }), after = Date.now() - t; await wait(700); const shut = await shot(m, 'player.png');
      await page('cabin.window.place({ x: 80, y: 60 }), true'); await until('it lies there', () => m.getPosition()[0] === 80, 6000); const [x0, y0] = m.getPosition(), hand = (type: 'mouseDown' | 'mouseMove' | 'mouseUp', x: number, y: number) => m.webContents.sendInputEvent({ type, x, y, globalX: x0 + x, globalY: y0 + y, button: 'left', clickCount: 1, ...(type === 'mouseMove' && { modifiers: ['leftbuttondown'] }) });
      hand('mouseMove', 200, 120); hand('mouseDown', 200, 120); await wait(60); for (const d of [10, 25, 40]) { hand('mouseMove', 200 + d, 120 + d / 2); await wait(40); } hand('mouseUp', 240, 140); const drawn = await until('it goes with the hand', () => { const p = m.getPosition(); return p[0] === x0 + 40 && p[1] === y0 + 20 && p; }, 4000).catch(() => { throw new Error(`the hand moved it from ${x0},${y0} to ${m.getPosition()}, ${m.getSize()}`); });
      await page(`cabin.window.place({ height: 560 }), cabin.window.pin(false), true`); const tall = await until('a longer one', () => m.getSize()[1] === 560 && m.getSize(), 6000).catch(() => { throw new Error(`it is ${m.getSize()}`); }); /* no higher: some screens are small */ const pinned = m.isAlwaysOnTop(); await page('cabin.window.pin(true), true'); await until('it is on top', () => m.isAlwaysOnTop(), 6000); await wait(600);
      // Drawn out, the cover comes to rest above the name. A window that nobody sees moves on only when a picture of it is taken.
      let lies: number[] = []; await until('the cover at rest', async () => { await m.webContents.capturePage(undefined, { stayHidden: true }); lies = await page<number[]>(`(() => { const a = document.querySelector('.pl-art')?.getBoundingClientRect(), n = document.querySelector('.pl-name b')?.getBoundingClientRect(); return a && n ? [a.left, a.top, a.right, a.bottom, n.top].map(Math.round) : []; })()`); return lies.length === 5 && lies[0] >= 0 && lies[1] >= 0 && lies[2] <= 400 && lies[2] - lies[0] > 200 && lies[3] <= lies[4]; }, 8000).catch(() => { throw new Error(`the cover lies at ${lies}`); });
      await wait(200); const open = await shot(m, 'player-tall.png');
      await page('cabin.window.close(), true').catch(() => {}); await until('it is gone', () => !o.windows.float('player') && !o.windows.floatOpen('player'));
      if (small.join() !== '400,400' || pinned) throw new Error(`${small} ${pinned}`); return { small, colours, after, drawn, tall, lies, shut, open };
    });
    await check('the words on the desktop', async () => {
      await c.executeJavaScript(`cabin.window.float('words', true)`); const m = (await until('the words', () => o.windows.float('words')))!, page = <T>(code: string) => m.webContents.executeJavaScript(code) as Promise<T>;
      await until('its page', () => page(`cabin.window.self === 'words' && !!document.querySelector('.dw')`)); await page('cabin.window.through(false), cabin.window.through(true), true'); await wait(900);
      let corner = 0; await until('a clear corner', async () => (corner = (await m.webContents.capturePage(undefined, { stayHidden: true })).toBitmap()[3]) <= 3, 8000).catch(() => { throw new Error(`the corner is not clear: ${corner}`); }); const top = m.isAlwaysOnTop(), everywhere = m.isVisibleOnAllWorkspaces(), size = m.getSize(), pic = await shot(m, 'words.png'), { x, y, width, height } = m.getBounds(), told = await page<number[]>('[screenX, screenY, innerWidth, innerHeight]');
      if (told.join() !== [x, y, width, height].join()) throw new Error(`the page takes itself to be at ${told}, it is at ${[x, y, width, height]}`); // where the words lie is kept as the page sees it
      await c.executeJavaScript(`cabin.window.float('words', false)`); await until('they are gone', () => !o.windows.float('words')); return top && { size, everywhere, pic };
    });
    await check('both windows share a channel', async () => {
      const m = o.windows.mini()!, p = m.webContents.executeJavaScript(`new Promise((ok) => { new BroadcastChannel('smoke').onmessage = (e) => ok(e.data); })`) as Promise<string>;
      await wait(100); await c.executeJavaScript(`new BroadcastChannel('smoke').postMessage('hello')`); return (await p) === 'hello';
    });
    await check('the animals hear the keys', async () => {
      const m = o.windows.mini()!, p = m.webContents.executeJavaScript(`new Promise((ok) => { const off = cabin.window.onKeys((n) => { off(); ok([n.keys, n.clicks].join()); }); })`) as Promise<string>;
      await wait(100); m.webContents.send('cabin:event', 'keys', '{"keys":2,"clicks":1}'); return (await p) === '2,1';
    });
    // Only whether there is something that can count. What it counts meanwhile is not looked at.
    await check('something counts the keys', async () => {
      if (o.keys.counting()) return false; // nobody sees the animals here
      o.keys.want(true); const name = await until('the counter', o.keys.counting, 18_000).catch(() => ''); o.keys.want(false);
      process.stdout.write(`smoke: keys are counted by ${name || 'nobody'}\n`);
      return process.platform !== 'darwin' ? name || 'nobody' : name === 'native' || (!app.isPackaged && name); // elsewhere it may be missing, and then the animals do not type
    });
    await check('a restore starts the page again', async () => {
      const gone = new Promise<void>((ok) => c.once('did-finish-load', () => ok()));
      await c.executeJavaScript(`(async () => { await cabin.store.save('smoke', { a: 2 }); const b = (await cabin.store.backups()).at(-1); await cabin.store.restore(b.id); })()`);
      await gone; await until('the page', () => c.executeJavaScript(`(document.getElementById('root')?.childElementCount ?? 0) > 0`));
      return c.executeJavaScript(`Promise.all([cabin.store.load(), cabin.store.backups()]).then(([d, b]) => d.smoke?.a !== 2 && b.some((x) => x.reason === 'before-restore') && b.map((x) => x.reason))`);
    });
    // One evening: the room and the record of a backup come back, the record plays, its words are there, and all of it is saved.
    const text = (what: string) => c.executeJavaScript(`document.body.textContent.includes(${JSON.stringify(what)})`), press = (label: string) => c.executeJavaScript(`(() => { const b = document.querySelector('.dock [aria-label="${label}"]'); b?.click(); return !!b; })()`);
    await check('a backup brings back the room and the record', async () => {
      const again = async (code: string) => { const gone = new Promise<void>((ok) => c.once('did-finish-load', () => ok())); await c.executeJavaScript(code); await gone; await until('the bar', () => c.executeJavaScript(`!!document.querySelector('.dock .pp')`)); };
      await again(`(async () => {
        const off = cabin.library.onChange(() => {}); await cabin.library.addFolder(); let s; do { await new Promise((r) => setTimeout(r, 200)); s = await cabin.library.get(); } while (s.scanning || !s.tracks.length); off();
        await cabin.store.save('player', { queue: s.albums[0].tracks, index: 0, time: 0, volume: .5, repeat: 'all', from: { kind: 'album', id: s.albums[0].id, title: s.albums[0].title } }); await cabin.store.save('been', { last: 'listen', room: 'listen' });
        await cabin.store.restore((await cabin.store.backups()).at(-1).id); })()`);
      await again(`(async () => { for (const b of await cabin.store.backups()) if (b.reason === 'before-restore') { await cabin.store.restore(b.id); break; } })()`);
      return until('the song on the bar', () => c.executeJavaScript(`document.querySelector('.dk-name b, .li-names h2')?.textContent`));
    });
    await check('the room is painted', () => painted('the room', w));
    // Where the graphics chip can draw, the living room has to be there. Only a machine without one (some build runners) may show the painting that hangs in its place.
    await check('it lives where it can', () => c.executeJavaScript(`(async () => {
      const gl = !!document.createElement('canvas').getContext('webgl2'), hangs = !!document.querySelector('.stage .hangs'); let n = 0; const t = performance.now(); while (performance.now() - t < 1000) { await new Promise(requestAnimationFrame); n++; }
      return gl !== hangs && (gl ? 'drawn' : 'hangs there') + ', ' + n + ' frames a second'; })()`));
    await check('one press and it plays', async () => { await press('播放'); return until('the music', () => c.executeJavaScript(`!!document.querySelector('.dock [aria-label="暂停"]') && document.querySelector('.dk-tail').textContent.startsWith('0:02') && document.querySelector('.dk-tail').textContent`)); });
    await check('its words are there', () => until('the words', () => text('唱到这一句')));
    await check('the picture of the room', () => shot(w, 'room.png'));
    await check('the evening is saved', async () => { await press('暂停'); await wait(900); return c.executeJavaScript(`cabin.store.load().then((d) => d.player.time > 1 && d.player.queue.length > 1 && d.been.last === 'listen' && [d.player.time, d.player.queue[d.player.index].title, d.been.last])`); });
    // And an afternoon of work: the word 专注 leads to a place, one press begins, the search lies over it and takes nobody away.
    const word = (name: string) => c.executeJavaScript(`(() => { const b = [...document.querySelectorAll('.strip nav button')].find((x) => x.textContent.includes('${name}')); b?.click(); return !!b; })()`), slip = (sel: string) => c.executeJavaScript(`document.querySelector('.desk-slip ${sel}')?.textContent ?? ''`) as Promise<string>;
    await check('a place to work', async () => { await word('专注'); await until('the slip', async () => (await slip('.do')) === '开始'); return painted('the place', w); });
    await check('one press begins', async () => {
      await c.executeJavaScript(`document.querySelector('.desk-slip .do').click()`); // at the desk the flip clock in the painting counts, the slip has only the words
      await until('it runs', () => c.executeJavaScript(`!!document.querySelector('.desk-slip.runs') && [...document.querySelectorAll('.desk-slip button')].map((b) => b.textContent).join() === '暂停,结束'`));
      return until('it is saved', () => c.executeJavaScript(`cabin.store.load().then((d) => { const f = d.focus, age = f ? Date.now() - f.startedAt : -1; return f?.mode === 'focus' && f.pausedAt == null && age >= 0 && age < 30000 && { length: f.length, age }; })`));
    });
    await check('the search opens where one is', async () => {
      await c.executeJavaScript(`document.querySelector('.strip [aria-label="搜索"]').click()`); await until('its field', () => c.executeJavaScript(`document.activeElement?.tagName === 'INPUT' && !!document.querySelector('.desk-slip')`));
      await until('the panel is there', () => c.executeJavaScript(`(() => { let e = document.activeElement, o = 1; while (e && e.nodeType === 1) { o *= +getComputedStyle(e).opacity; e = e.parentElement; } return o > .98; })()`)); await wait(120); await shot(w, 'search.png'); await c.executeJavaScript(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })), true`); return until('it is gone', () => c.executeJavaScript(`document.activeElement?.tagName !== 'INPUT'`));
    });
    await check('nothing was shown', () => o.windows.all().every((x) => !x.isVisible()));
    await wait(Number(process.env.CABIN_SMOKE_WAIT) || 2500);
    await check('picture', () => shot(w, 'main.png'));
    // Read by the caller once the process has ended: what the page saves on its last breath must be on disk.
    await c.executeJavaScript(`addEventListener('pagehide', () => { cabin.store.save('smoke-last', { at: 'pagehide' }); }); true`);
  } catch (e) { fatal = String((e as Error).stack ?? e); }
  const failed = checks.filter((x) => !x.ok).length;
  fs.writeFileSync(path.join(out, 'smoke.json'), JSON.stringify({ version: app.getVersion(), packaged: app.isPackaged, electron: process.versions.electron, data: o.dir, longestPause: Math.round(pauses.max / 1e6), failed, fatal, checks, messages: [...new Set(messages)] }, null, 1));
  process.stdout.write(`smoke: ${checks.length - failed} of ${checks.length} passed${fatal ? ` — ${fatal}` : ''}\n`);
  process.exitCode = failed || fatal ? 1 : 0; o.leave();
}
