// Package 6 owns this folder. For now every body is drawn as the Tin Can.
import type { BodyId, Levels } from '../../../core/types';
import type { RocketModel } from '../../contracts';
import { buildTinCan } from './tincan';

export function buildRocket(_body: BodyId, levels: Levels): RocketModel {
  return buildTinCan(levels);
}
