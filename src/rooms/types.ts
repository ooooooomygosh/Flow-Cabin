// What a scene brings with it besides its painting. Each one lives in a folder of its own under src/rooms.
import type { ComponentType } from 'react';
import type { SceneId } from '../stage/types.ts';
import type { Stage } from '../stage/stage.ts';

export interface At { /** Window pixels. */ x: number; y: number }
/** A painted object (named in scene.json under `things`). */
export interface Thing {
  /** Shown beside it under the pointer. null: nothing to say, and nothing happens on a click. */
  label(): string | null;
  run?(at: At): void;
}
export interface Room {
  id: SceneId;
  name: string;
  /** What one does here, a few words for the house and the strip. */
  note: string;
  /** Lies on the painting while the scene is on screen. Use Pin and Card. */
  View?: ComponentType;
  /** What the painted objects do. A name that is missing here falls back to src/rooms/common.ts. */
  things?: Record<string, Thing>;
  /** Four times a second while the scene is shown, and once when it comes up: spots, wishes, toys. */
  live?(stage: Stage): void;
  /** What is going on in this room, in a few words, for the house. '' when nothing is. */
  now?(): string;
}
