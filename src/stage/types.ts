// What a scene's art folder contains. Every coordinate is in pixels of the painted master (`size`), whatever the size of the files.
export type SceneId = 'house' | 'desk' | 'plan' | 'shop' | 'listen' | 'rest' | 'brew' | 'train' | 'roof' | 'days';
export type StyleId = 'ink' | 'soft';
/** day, dusk and night follow the clock. dim is the night with the lamp switched off. */
export type Light = 'day' | 'dusk' | 'night' | 'dim';
export type Box = [x: number, y: number, w: number, h: number];
export type Quad = [x: number, y: number][];

export interface Layer {
  id: string; box: Box;
  /** Turning point of the layer: the neck for a head, the hip for a cat. */
  pivot: [number, number];
  /** Eyes, drawn over the layer in its own coordinates. */
  face?: { box: Box };
}
export interface Spot {
  /** Corners on the picture: top left, top right, bottom right, bottom left. */
  quad: Quad;
  /** `room` is lit by what is painted there, `held` moves with the figure and lets the fingers show. */
  on?: 'room' | 'held';
  /** Colour of the blank surface in full light; everything darker on it is shade. */
  blank?: [number, number, number];
  /** How much of the painted shade falls on the content, 0…1. */
  shade?: number;
  /** A disc that can turn. */
  round?: boolean;
  /** What a thing looks like with the lamp out, painted dark already: it is there as far as the lamp has gone. */
  out?: boolean;
}
export interface ClipArt { file: string; box: Box; frames: number; fps: number; /** Frame where the pose is held, and for how many seconds. */ hold: number; rest: number; lights: Light[] }
export type Air = 'snow' | 'rain' | 'steam' | 'dust' | 'embers';
export interface SceneArt {
  size: [number, number];
  /** What has to stay in view when the window is narrower or flatter than the picture. */
  focus: [number, number];
  lights: Light[];
  layers: Layer[];
  spots: Record<string, Spot>;
  /** Things to click, front to back. */
  things: Record<string, Quad>;
  clips: Record<string, ClipArt>;
  /** Where steam rises, light flickers, sparks fly. */
  steam?: [x: number, y: number, size: number][];
  fire?: Box;
  dust?: Box;
  /** She leans on something and moves only a little, 0…1. */
  /** Where the sky can be seen, when it is only a corner of the picture: snow and rain fall there. */
  sky?: Box;
  calm?: number;
  /** Her eyes are closed in the painting. */
  closed?: boolean;
  /** Surfaces that carry something of the app: a sheet, a wall, shelves. */
  areas?: Record<string, Box>;
  /** Drawn loops that burn all the time. */
  loops?: Record<string, LoopArt>;
  /** A vessel that fills up: painted full, shown up to a level. */
  fill?: { box: Box; top: number; bottom: number; left: number; right: number };
  /** Land that passes behind the window, far to near. */
  view?: { box: Box; layers: { id: string; box: Box; speed: number; tile: number }[] };
  /** Small things that can be picked up, moved or switched on. */
  toys?: Record<string, { box: Box; pivot: [number, number] }>;
  /** The house: a second picture with everything switched off and the order of the rooms in the zone map. */
  zones?: SceneId[];
}
export interface LoopArt { file: string; box: Box; cols: number; rows: number; frames: number; fps: number; gain: Partial<Record<Light, [number, number, number]>> }
