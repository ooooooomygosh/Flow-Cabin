// What a scene brings with it besides its painting. Each one lives in a folder of its own under src/rooms.
import type { ComponentType } from 'react';
import type { SceneId } from '../stage/types.ts';
import type { Stage } from '../stage/stage.ts';

export interface At { /** Window pixels. */ x: number; y: number }
/** A painted object (named in scene.json under `things`). */
export interface Thing {
  /** A promise shown beside it under the pointer: it is kept within a moment, where one can see or hear it. null: it answers without words. */
  label(): string | null;
  /** false: just now it is only part of the picture (a lamp by day). */
  can?(): boolean;
  run?(at: At): void;
}
export interface Room {
  id: SceneId;
  name: string;
  /** What there is to see here, a few words under its small picture. In a place: how the painting tells the time. */
  note: string;
  /** Lies on the painting while the scene is on screen. Use Pin and Card. */
  View?: ComponentType;
  /** What the painted objects do. A name that is missing here falls back to src/rooms/common.ts. */
  things?: Record<string, Thing>;
  /** What the pointer is over has changed: a thing one can click, or nothing. */
  over?(name: string | null): void;
  /** Four times a second while the scene is shown, and once when it comes up: spots, wishes, toys. */
  live?(stage: Stage): void;
}
