/** Creates every screen. Each screen shows and hides itself by listening to the bus. */
import './kit/kit.css';
import type { Screen, UiDeps } from './contracts';
import { createEnding } from './ending';
import { createHints } from './hints';
import { createHowto } from './howto';
import { createHud } from './hud';
import { createLaunchBars } from './launchBars';
import { createMenu } from './menu';
import { createMissions } from './missions';
import { createMissionCard } from './missions/card';
import { createPause } from './pause';
import { createRegionTitle } from './regionTitle';
import { createResults } from './results';
import { createSettings } from './settings';
import { createShop } from './shop';

export function createUi(deps: UiDeps): { update(dt: number): void } {
  // Order is stacking order: later screens lie on top of earlier ones.
  const screens: Screen[] = [
    createHud(deps),
    createRegionTitle(deps),
    createLaunchBars(deps),
    createMissionCard(deps),
    createHints(deps),
    createResults(deps),
    createMenu(deps),
    createShop(deps),
    createEnding(deps),
    createPause(deps),
    createHowto(deps),
    createSettings(deps),
    createMissions(deps),
  ];
  return {
    update(dt) {
      for (const screen of screens) screen.update?.(dt);
    },
  };
}
