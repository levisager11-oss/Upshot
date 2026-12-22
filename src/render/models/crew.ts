/**
 * The ground crew round the catapult: mechanics, a flag marshal, the farm dog, hens on the bales
 * and a pig that would like to come along. They look at the rocket, and jump when it goes.
 *
 * World metres, the catapult's pivot at x = START_X; the ground is y = 0 of the group.
 */
import * as THREE from 'three';
import { HERO_SCALE } from '../../core/constants';
import { Life, bird, dog, flag, person, pig } from '../scenery/kitA/life';

export function buildCrew(worldX: number): THREE.Mesh {
  const life = new Life();
  const S = HERO_SCALE;
  // On the bales (tops at 0.68 and 1.36 of the catapult's metres).
  life.add(bird(0), -7.55 * S, 0.68 * S, -2.95 * S, 0.5, 0.1, { scale: 1.5, jump: 0.7 });
  life.add(bird(1), -6.5 * S, 1.36 * S, -3.1 * S, -0.4, 0.5, { scale: 1.6, jump: 0.8 });
  life.add(bird(2), -5.0 * S, 0, -1.6 * S, 0.9, 0.8, { scale: 1.4, jump: 0.5 });
  life.add(bird(0), -5.5 * S, 0, -1.3 * S, 2.4, 0.3, { scale: 1.4, jump: 0.5 });
  // Mechanics: one at the winch, one with the paint pots, one who points the way.
  life.add(person(1, 'cheer', 'crew'), -0.1 * S, 0, 2.55 * S, -0.5, 0.2, { scale: 1.55, jump: 0.7 });
  life.add(person(4, 'wave', 'crew'), 5.1 * S, 0, 0.75 * S, -0.7, 0.7, { scale: 1.55, jump: 0.6 });
  life.add(person(2, 'point', 'crew'), 6.2 * S, 0, -0.95 * S, -0.9, 0.45, { scale: 1.55, jump: 0.6 });
  life.add(person(6, 'camera'), 4.3 * S, 0, -2.3 * S, -0.9, 0.9, { scale: 1.5, jump: 0.4 });
  // The dog and the pig.
  life.add(dog(0), 2.75 * S, 0, 2.3 * S, -0.9, 0.35, { scale: 1.7, jump: 0.9 });
  life.add(pig(), -8.7 * S, 0, -1.2 * S, 0.3, 0.6, { scale: 1.5, jump: 0.6 });
  life.add(flag(0xf2583e, 0xfff8ec, 6.5), 8.6 * S, 0, -2.2 * S, 0, 0.2);
  life.add(flag(0xffc533, 0xfff8ec, 6.5), -9.4 * S, 0, -2.6 * S, 0, 0.6);
  const mesh = life.build(worldX)!;
  mesh.name = 'crew';
  return mesh;
}
