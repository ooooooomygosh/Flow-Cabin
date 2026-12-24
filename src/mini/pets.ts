// Who lives on the desktop, and how large. Kept with everything else.
import { createStore } from '../lib/store.ts';
import { persist } from '../lib/persist.ts';
import { PETS, revivePets, type Pets, type Who } from './shape.ts';
export { PETS, type Pets } from './shape.ts';

export const NAME: Record<Who, string> = { cat: '可颂', dog: '麻薯', both: '可颂和麻薯' };
export const pets = createStore<Pets>(PETS);
/** Whether they are out on the desktop now, as far as the main window has heard. */
export const outside = createStore<{ on: boolean }>({ on: false });
export const initPets = (): void => { persist(pets, 'pets', (s) => s, revivePets); };
