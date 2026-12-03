import type { RegionId } from '../../core/types';
import type { SceneryProvider } from '../contracts';
import { city } from './city';
import { coast } from './coast';
import { desert } from './desert';
import { meadows } from './meadows';
import { mountains } from './mountains';
import { spaceportZone } from './spaceportZone';

export const SCENERY: Record<RegionId, SceneryProvider> = { meadows, coast, desert, mountains, city, spaceport: spaceportZone };
