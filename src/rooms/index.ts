import type { SceneId } from '../stage/types.ts';
import type { Room } from './types.ts';
import { house } from './house/index.tsx';
import { desk } from './desk/index.tsx';
import { plan } from './plan/index.tsx';
import { shop } from './shop/index.tsx';
import { listen } from './listen/index.tsx';
import { rest } from './rest/index.tsx';
import { brew } from './brew/index.tsx';
import { train } from './train/index.tsx';
import { roof } from './roof/index.tsx';
import { days } from './days/index.tsx';

export const ROOMS: Record<SceneId, Room> = { house, desk, plan, shop, listen, rest, brew, train, roof, days };
