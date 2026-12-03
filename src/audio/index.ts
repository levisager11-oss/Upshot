// STAND-IN (package 11 replaces this file). Keeps the contract: createAudio(deps): AudioDirector.
import type { AudioDirector, Bus, SaveStore } from '../core/contracts';

/** Music files, served from public/music/. */
export const MUSIC_TRACKS = ['menu', 'meadows', 'coast', 'desert', 'mountains', 'city', 'spaceport'] as const;

export function createAudio(_deps: { bus: Bus; store: SaveStore }): AudioDirector {
  return { update() { /* silent */ } };
}
