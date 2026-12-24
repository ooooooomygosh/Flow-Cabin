// The words on the wall and the line in the other rooms, measured in a real browser:  node test/lyrics/browser.mjs [part of a name]
import { openApp, report } from '../player/page.mjs';
const only = process.argv[2] ?? '', { check, done } = report(), app = await openApp('mock&view=listen&hour=22'), { page } = app;
const run = async (name, fn, arg) => { if (!name.includes(only)) return null; const r = await page.evaluate(fn, arg).catch((e) => ({ crash: e.message })); if (r?.crash) { check(name, false, r.crash.slice(0, 600)); return null; } return r; };

// First of all: the made-up lyrics of the other checks bring their own clock.
const exact = await run('a line that is clicked', async () => {
  const P = dev.player, out = []; dev.player.next(); await P.play(); await until(() => dev.lyrics.lyrics.get().data?.lines.length > 3); await nap(600); const lines = dev.lyrics.lyrics.get().data.lines;
  P.seek(lines[2].start + .3); await nap(1100);
  for (const i of [3, 2, 1, 2]) { const row = [...document.querySelectorAll('.ly-row')].find((r) => r.textContent.includes(lines[i].text)), b = row.getBoundingClientRect(), o = { bubbles: true, clientX: b.left + 80, clientY: b.top + b.height / 2, pointerId: 1, button: 0 }, e = document.elementFromPoint(o.clientX, o.clientY); e.dispatchEvent(new PointerEvent('pointerdown', o)); e.dispatchEvent(new PointerEvent('pointerup', o)); out.push(+(P.position() - lines[i].start).toFixed(3)); await nap(900); }
  P.pause(); return out;
});
if (exact) check('a clicked line is sung from its beginning', exact.every((d) => d <= 0 && d > -.12), JSON.stringify(exact));

const rows = await run('rows keep their distance', async () => {
  // The furthest any row reaches into the next one, once the page has come to rest.
  const worst = () => { const r = [...document.querySelectorAll('.ly-row.ly-live')].map((e) => e.getBoundingClientRect()).filter((b) => b.height).sort((a, b) => a.top - b.top); return Math.round(Math.max(...r.slice(1).map((x, i) => r[i].bottom - x.top))); };
  const L = dev.lyrics, out = {}; await until(() => document.querySelector('.li-words .ly')); await L.demo('zh', 2); await nap(500);
  const button = async (text) => { if (!document.querySelector('.li-slip')) document.querySelector('.li-word').click(); await until(() => document.querySelector('.li-slip')); [...document.querySelectorAll('.li-slip button')].find((b) => b.textContent === text).click(); }; // the slip goes when the controls go
  for (const [name, change] of [['size', () => button('大一点')], ['font', () => button('黑体')], ['translation', () => L.lyrics.set({ translation: false })]]) { await L.demo('en', 21); await nap(900); await change(); await nap(1500); out[name] = worst(); await L.demo('zh', 2); await nap(300); }
  L.lyrics.set({ size: 1, font: 'serif', translation: true }); return out;
});
if (rows) check('the first change of size, typeface or translation after a new song moves every row', Object.values(rows).every((v) => v <= 1), JSON.stringify(rows));

const named = await run('the song is named', async () => {
  const L = dev.lyrics, out = {}, t = dev.player.player.get().queue[dev.player.player.get().index], seen = (e) => e && getComputedStyle(e).visibility !== 'hidden' && !!e.offsetWidth, large = () => seen(document.querySelector('.ly-title h2')) && document.querySelector('.li-wall').classList.contains('named'), small = () => seen(document.querySelector('.li-names h2'));
  for (const [kind, at] of [['zh', 21], ['zh', 1], ['plain', 1], ['instrumental', 1], ['none', 1], ['loading', 1]]) { await L.demo(kind, at); await nap(900); out[`${kind} ${at}`] = `${large() ? 'large' : ''}${small() ? 'small' : ''}`; } return { out, title: t.title };
});
if (named) check('the song says its name once: large while nobody sings, small beside the sleeve while someone does or a booklet of words has the wall', Object.entries(named.out).every(([k, v]) => v === (k === 'zh 21' || k === 'plain 1' ? 'small' : 'large')), JSON.stringify(named));

const strip = await run('the name in the room', async () => {
  const { bridge } = await import('/src/bridge/index.ts'), old = bridge.music.lyrics, out = {}, text = () => [...document.querySelectorAll('.ly-sub .ly-line:not(.ly-out) .ly-t')].map((e) => e.textContent).join(); bridge.music.lyrics = async () => null; dev.settings.settings.set({ ritual: false, subtitle: true }); dev.nav.go('brew'); await until(() => document.querySelector('.ly-sub')); await nap(900);
  const name = () => { const { queue, index } = dev.player.player.get(); return `${queue[index].title} · ${queue[index].artists.join(' / ')}`; };
  dev.nav.nav.set({ idle: false }); dev.player.next(); await nap(300); out.awake = text(); dev.nav.nav.set({ idle: true }); dev.player.next(); await nap(300); out.idle = text() === name(); await nap(3000); out.stays = text() === name(); await nap(1200); out.after = text(); dev.player.pause(); bridge.music.lyrics = old;
  // A word of 160 letters has to break somewhere.
  dev.nav.nav.set({ idle: false }); const w = 'x'.repeat(160), wide = async (l) => { await dev.lyrics.demo('line', 0); dev.lyrics.lyrics.set({ data: { kind: l.words ? 'word' : 'line', from: '', lines: [{ start: 0, end: 900, ...l }] } }); await nap(200); return [...document.querySelectorAll('.ly-sub .ly-line:not(.ly-out) *')].every((e) => { const b = e.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; }); };
  out.long = [await wide({ text: w }), await wide({ text: 'a', translation: w }), await wide({ text: `a ${w}`, words: [{ text: 'a ', start: 0, end: 1 }, { text: w, start: 1, end: 9 }] })]; return out;
});
if (strip) check('with the controls away a new song gives its name for four seconds, long words stay inside', strip.awake === '' && strip.idle && strip.stays && strip.after === '' && strip.long.every(Boolean), JSON.stringify(strip));

check('no page errors', app.errors.length === 0, app.errors.join(' | ').slice(0, 300));
await app.close(); done();
