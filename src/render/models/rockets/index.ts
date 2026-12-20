// The seven rocket bodies. Each is built from the workshop's shared parts (parts.ts) and changes
// its look with the upgrade tracks at levels 1, 4, 7 and 10 (common.ts).
import type { BodyId, Levels } from '../../../core/types';
import type { RocketModel } from '../../contracts';
import { buildAnvil } from './anvil';
import { buildComet } from './comet';
import { buildShuttle } from './shuttle';
import { buildDart } from './dart';
import { buildKite } from './kite';
import { buildPebble } from './pebble';
import { buildTinCan } from './tincan';

const BUILDERS: Record<BodyId, (levels: Levels) => RocketModel> = {
  tincan: buildTinCan,
  kite: buildKite,
  dart: buildDart,
  pebble: buildPebble,
  anvil: buildAnvil,
  comet: buildComet,
  shuttle: buildShuttle,
};

export function buildRocket(body: BodyId, levels: Levels): RocketModel {
  return (BUILDERS[body] ?? buildTinCan)(levels);
}
