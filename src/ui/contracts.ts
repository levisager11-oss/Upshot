import type { Shot } from '../render/album';
import type { Bus, Economy, GameApi, InputSource, SaveStore, ShopService } from '../core/contracts';

/** What every screen gets. */
export interface UiDeps {
  /** The layer over the canvas that screens add their elements to. */
  root: HTMLElement;
  bus: Bus;
  store: SaveStore;
  economy: Economy;
  shop: ShopService;
  game: GameApi;
  input: InputSource;
  /** The pictures taken on the last flight. */
  shots(): Shot[];
}

/**
 * A screen or overlay. Each one lives in its own folder under src/ui/ and is created by
 * `create<Name>(deps: UiDeps): Screen`. It adds its elements to deps.root once, listens to the
 * bus for what it needs (most screens show and hide themselves on `phase`), and brings its own
 * CSS file. update() is called every frame while the game runs.
 */
export interface Screen {
  update?(dt: number): void;
}
