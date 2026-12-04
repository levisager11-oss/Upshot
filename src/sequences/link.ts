/**
 * What the docking sequence and the ending screen share. Both are package 15's; the contracts
 * between the view and the sequence (DockingContext) and between the UI and the game (UiDeps)
 * stay as they are, so the two talk through this small object instead.
 */
import type { BodyId, Insets } from '../core/types';

export const dockLink = {
  /**
   * The part of the screen the ending screen will cover (CSS pixels), measured before it shows,
   * so the hero shot can leave the docked rocket in the part that stays free.
   */
  insets: { left: 0, right: 0, top: 0, bottom: 0 } as Insets,
  /** True once the ending screen has measured itself for this docking. */
  measured: false,
  /** The body in use (for the clunk's event payload). */
  body: 'tincan' as BodyId,
  /**
   * Set by a finished sequence: keeps the hero shot gently alive. The view stops calling the
   * sequence once it is done, so the ending screen calls this from its own update while it shows.
   */
  afterglow: null as ((dt: number) => void) | null,
};
