// Which line belongs to which room. A page that lies over the rooms has the bead.
import type { View } from '../../nav.ts';
import { bead } from './bead.ts';
import { cat } from './cat.ts';
import { ember } from './ember.ts';
import type { Hand } from './hand.ts';
import { nib } from './nib.ts';
import { star } from './star.ts';
import { train } from './train.ts';

const HANDS: Partial<Record<View, Hand>> = { desk: nib, rest: ember, train, roof: star, house: cat };
export const handOf = (v: View): Hand => HANDS[v] ?? bead;
