/** Palette colours at x, cached (colorAt converts colours each call; ground colouring asks a lot). */
import * as THREE from 'three';
import type { World } from '../../../core/contracts';
import type { RegionId } from '../../../core/types';
import { colorAt, PALETTES, regionBlend } from '../../style';
import type { Key } from './batch';

const cache = new Map<number, THREE.Color>();
const KEYS: Key[] = ['ground', 'groundDark', 'groundAccent', 'water', 'waterDeep', 'foam', 'far', 'mid', 'near', 'propA', 'propB', 'lamp', 'plant', 'wood'];

/** 'plant' is the green of growing things, which each palette keeps under a different name. */
const PLANT: Record<RegionId, Base> = { meadows: 'near', coast: 'groundAccent', desert: 'propA', mountains: 'propA', city: 'near', spaceport: 'near' };
type Base = Exclude<Key, 'plant' | 'wood'>;
/** 'wood' is a warm brown mixed from each palette. */
const WOOD: Record<RegionId, [Base, Base, number]> = {
  meadows: ['groundDark', 'propA', 0.5],
  coast: ['groundDark', 'propA', 0.35],
  desert: ['near', 'groundDark', 0.45],
  mountains: ['near', 'propA', 0.5],
  city: ['near', 'propA', 0.4],
  spaceport: ['near', 'propA', 0.4],
};
const tmp = new THREE.Color();
const tmp2 = new THREE.Color();
function one(r: RegionId, key: 'plant' | 'wood', out: THREE.Color): THREE.Color {
  const p = PALETTES[r];
  if (key === 'plant') return out.setHex(p[PLANT[r]]);
  const [a, b, t] = WOOD[r];
  return out.setHex(p[a]).lerp(tmp2.setHex(p[b]), t);
}
function virtualAt(world: World, x: number, key: 'plant' | 'wood', out: THREE.Color): THREE.Color {
  const { a, b, t } = regionBlend(world, x);
  one(a, key, out);
  if (a !== b && t > 0) out.lerp(one(b, key, tmp), t);
  return out;
}
let owner: World | null = null;

export function pal(world: World, x: number, key: Key, out: THREE.Color): THREE.Color {
  if (owner !== world) {
    cache.clear();
    owner = world;
  }
  const k = KEYS.indexOf(key) * 1e8 + Math.round(x) + 5e7;
  let c = cache.get(k);
  if (!c) {
    c = key === 'plant' || key === 'wood' ? virtualAt(world, Math.round(x), key, new THREE.Color()) : colorAt(world, Math.round(x), key, new THREE.Color());
    if (cache.size > 20000) cache.clear();
    cache.set(k, c);
  }
  return out.copy(c);
}
