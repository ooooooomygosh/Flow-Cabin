// The sheet on the wall: what there is to do, day by day.
import { nextOf } from '../../plan/model.ts';
import { plan as saved } from '../../plan/state.ts';
import type { Room } from '../types.ts';
import { Sheet } from './Sheet.tsx';
import { dawn, sheet, writeHere } from './sheet.ts';

export const plan: Room = { id: 'plan', name: '日程', note: '写下要做的事', View: Sheet, live: dawn, things: { sheet: { label: () => null, run: writeHere } } };
if (import.meta.env.DEV) Object.assign(window, { plan: { saved, sheet, nextOf } });
