// The sounds by name.
import type { SoundId } from '../ambience/index.ts';

/** The eight one can turn up and down, in the order of the card. Rain is two recordings and one word. */
export const SLIDERS: { id: Exclude<SoundId, 'storm'>; name: string }[] = [{ id: 'rain', name: '雨' }, { id: 'wind', name: '风' }, { id: 'fire', name: '炉火' }, { id: 'waves', name: '海浪' }, { id: 'birds', name: '鸟' }, { id: 'crickets', name: '夜虫' }, { id: 'cafe', name: '咖啡馆' }, { id: 'train', name: '列车' }];
export const NAMES = Object.fromEntries(SLIDERS.map((s) => [s.id, s.name])) as Record<Exclude<SoundId, 'storm'>, string>;
