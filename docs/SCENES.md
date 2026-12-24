# Scenes: how a room is made

The app is a house. Every function lives in a painted room; the painting *is* the interface. A folder `src/rooms/<id>/` holds
everything a room adds to its painting. `src/rooms/desk/` is the finished example: read it first, it sets the level of finish.

## What there is

- `src/rooms/types.ts`: `Room { id, name, note, View?, things?, live?(stage), now?() }`, `Thing { label(), run?(at) }`.
- **things**: painted objects by name, outlines in `public/art/ink/<id>/scene.json` → `things` (front to back). `label()` is the word shown
  beside the object under the pointer, `run` what a click does. Return `null` to stay silent. Names not listed fall back to
  `src/rooms/common.ts` (girl, cat, lamp, lantern, mug, deck, cover, window).
- **View**: React, mounted while the scene is on screen, inside `.pins` (a 1672×941 layer with the scale and offset of the picture).
  - `<Pin box={[x, y, w, h]}>` lies *on* the painting; inside it 1 px = 1 picture px (at 1440×900 the scale is .86, at 1080×700 .65,
    so body text on the painting is 19–22 px, never under 17).
  - `<Card at={[x, y]} side="above|below|left|right">` has its natural size in window pixels, stands beside a point and never leaves the visible area.
  - `quiet` on either: it leaves when the mouse has been still for four seconds.
- **live(stage)**: four times a second while the scene is shown. Set `stage.wish.*`, `stage.toy(name, level)`, `stage.put(spot, canvas)`.
  - spots (surfaces of the painting that take a picture: covers, labels, pages; lit and shaded by the painting): `scene.json` → `spots`.
    `put(spot, canvas | null)`. `label` and `cover` are kept up to date by SceneView with the record that is on.
  - `wish.fill` (jug in the kitchen), `wish.travel` 0…1 (train speed), `wish.fire`, `wish.steam`, `wish.dust` 0…1, `wish.rooms`.
  - `stage.act('tea' | 'stretch' | 'look')`, `stage.greet()`, `stage.strokeCat()`, `stage.toy(name, level, hop?)`, `stage.snap(width)` → canvas photo of the picture (16:10),
    `stage.toPicture(x, y)` / `toWindow`, `stage.spin` (turns of the record in radians). `theStage()` in `src/scene/look.ts` gives the stage anywhere, `wake(ms)` asks for full pace.
- `shown` (look.ts): the scene really on screen. `scene` (`src/scene/state.ts`): style, hour, rain, snow, wind, lamp. `lightAt(hourNow(hour))`.
- `nav`, `go(view, { id, tab, q })`, `back()` (`src/app/nav.ts`). Pages that lie over the scenes: library, album, playlist, journal, settings.
- Everything else already exists and works: `src/player` (queue, `playAlbum`, `playTracks`, `position`, `seek`), `src/library` (`library` store, `openAlbum`, `toggleHeart`, `toggleShelf`,
  `putOn` and menus in `actions.ts`), `src/lyrics`, `src/focus`, `src/days` (what was heard and done each day), `src/ambience` (`setSound`, `effect`), `src/outside` (weather, hour, saved evenings), `src/ui` (IconButton, Button, Slider, Switch, Tabs, Cover, openMenu, Dialog), `src/lib` (persist, bus, toast, format, sleeve).
- Pictures beside the scenes: `public/art/cards/term-01.webp … term-24.webp` (1040×585, the 24 solar terms: 01 小寒, 02 大寒, 03 立春, 04 雨水, 05 惊蛰, 06 春分, 07 清明, 08 谷雨, 09 立夏, 10 小满, 11 芒种, 12 夏至, 13 小暑, 14 大暑, 15 立秋, 16 处暑, 17 白露, 18 秋分, 19 寒露, 20 霜降, 21 立冬, 22 小雪, 23 大雪, 24 冬至),
  `cat-01 … cat-14.webp` (720×540, the cat 可颂 caught in 14 moments), `public/art/<style>/thumb/<scene>-<day|dusk|night>.webp` (480×270).
  Address them with `` `${import.meta.env.BASE_URL === '/' ? '/art' : './art'}/…` ``.

## The hand

- In a scene, what one reads or writes on is **paper** (`src/scene/slip.css`): class `slip` for a loose slip, `on-paper` for writing on painted paper; colours `--paper --pen --pen-2 --pen-3 --rule --mark`;
  they follow the light of the room. `.do` is the one next thing to do, `.say` are words that do something. What lies over the scenes (pages, panels) is **ink**. Do not mix them.
- Serif (`var(--serif)`, 700) for titles and what the listener wrote, sans for the rest. Small sizes, much room, hairlines. One accent on paper: `--mark`. On ink: `--gold`.
- Never: green, gradients for their own sake, glow, frosted panes (the player is clear, thick glass, and the only one: see below), capsule badges, emoji, English subheads, percentages, levels, coins, streaks, exclamation marks, explanations of the interface, disclaimers.
- Click the object itself. One action has one place. Nothing opens somewhere else when it can open where it is. Nothing moves the listener without being asked, least of all during a session.
- Cover as little of the painting as possible, never her face or the cat. An empty state is a painted room that looks right, with at most one short line.
- Words are short spoken Chinese, the way a friend would say it. No 您, no 哦, no marketing.
- Movement is quiet: 140–560 ms, `var(--ease)`. Animate `transform` and `opacity` only. Nothing may cost frames: no per-frame React renders, no layout reads in loops. A timer that draws is `every()` from `src/scene/beat.ts`, which rests while nobody looks. A picture drawn into a canvas comes from `painting()` or `pictures()` in `src/stage/pictures.ts`, not from an `img`.
- Keyboard: everything reachable by Tab, arrows inside groups, Enter/Space act, Escape closes. Inputs: `nativeEvent.isComposing` must not submit. Global keys are in `src/app/keys.ts`; inputs already swallow them.

## The player

`src/app/dock/` is a paperweight of clear glass that lies on the painting. In it the song is a line, and somebody of the room travels on it (`thread/`: the cat, the pen, the train, an ember …).

- `shape.ts` says where everything lies (pure, tested), `body.ts` moves it with springs and writes to the DOM without React, `glass.ts` and `glsl.ts` draw it into the canvas of the scene. On pages there is no canvas:
  `Lens.tsx` does the same with a `backdrop-filter`. `snow.ts` is the snow on its upper edge, which breaks when it opens.
- **What the hand is going for stays where it is.** Sleeve and words too: opened by a hand that comes for them, they wait in their place (`kept`, `onSong`), and only when it goes on do they make room for the heart and the button before play. At rest and open it has one middle; play and the three dots never move, neither when it opens nor when more comes out. What is behind the three dots comes out of the right end as a
  drop, or, where there is no room beside it or somebody sleeps there (the desk, the train), the row turns over in place. On the desk it lies under the slip (`src/rooms/desk/place.ts`): open, both have the same two edges,
  also while a panel pushes the picture aside: then the slip stays with the glass until the hand has left (`tie`). In the train it ends before the cat on the seat (`until`).
  A panel that is opened from the glass leaves it where it is while the hand is on it (`stays`), so a second click closes it, wherever the window has room for both; in the listening room it also stays without the name while the panel pushes the wall aside.
- A name that is cut off stands whole in the row of the times while the hand is on it (`dock.say`). What `body.ts` has written is remembered with the element (`write.ts`), never with its name: rooms take buttons away and bring new ones.
- **What belongs to the picture goes to the stage.** The glass is the last thing drawn into the canvas, so whatever is painted has to be in there before it: a picture for one place goes in with `stage.put` (a spot in `scene.json`, or one that is
  added, as `src/scene/unlit.ts` does for the paper lantern when the lamp is out). A canvas of its own on the page would lie in front of the glass. `test/scene/unlit.test.ts` watches over the roof.
- Only the stage knows whether it draws the glass, and says so (`dock.on`); otherwise `body.ts` steps by itself. If the glass cannot be made, or there is no WebGL at all, the room goes on and the player wears the glass of the pages (`pane` in `src/scene/look.ts`).
- One name is gone before the next one comes. On pages the glass takes its tint from the page (`Tone` in `Lens.tsx`): dark parts keep their own colour, only bright ones turn amber.
- **The line leads.** When it closes, the line of the song goes down first, the times are gone, and only then does the glass follow. Nothing is ever cut by its rim.
  Whoever travels on it and remembers pixels (the cat's place, steam, sparks) is told by `carry` when the line gets longer or shorter.
- A room leaves the lowest `LOW` (64) pixels to it at rest and `HIGH` (116) open (`src/scene/area.ts`). Cards that lie there are pushed up by it, faces and the cat must stay clear of it: `ENDS` in the same file is how far the painting
  is drawn out below, and in a low window the house stands a little higher so that the cat on the step can be seen.
- Words on it have at least 4.5 : 1 in every room, by day and by night. The shader takes away as much light as they need and no more, in the zones `body.ts` gives it (`g.quiet`). Whoever writes something new on the glass adds a zone.

## Code

TypeScript strict, `erasableSyntaxOnly`, imports with extension, own small store (`createStore`), `persist(store, key, pick, revive)`. Dense but readable, comments say why. No new packages, no network, no downloads.
Pure logic goes in its own `.ts` file with `node --test` tests under `test/<room>/`. Damaged saved data must never break a start (`revive`).

## Looking

`node scripts/shot.mjs out.png "mock&view=<id>" --size 1440x900 --wait 2500` starts its own server, headless and silent, at most three at once. Several queries: `"mock&view=a|mock&view=b"` → `out-0.png`, `out-1.png`.
`?hour=11|18|22`, `&style=soft`, `&lamp=off`, `&snow=.6`, `&rain=.5`, `&panel=queue`. `--do "js"` runs in the page (`window.dev` has nav, player, library, lyrics, focus, days, scene, ambience, bus; `window.stage`), `--click sel`, `--hover sel`. `mock` fills in an invented library, days and lyrics.
Look at 1080×700, 1440×900 and 1920×1080, by day and by night.
