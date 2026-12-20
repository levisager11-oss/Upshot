// Checks that the parts fit together: a whole flight runs without a browser.
import { describe, expect, it } from 'vitest';
import { DOCK_X, ROUTE, SIM_DT } from '../src/core/constants';
import type { InputAction, InputSource } from '../src/core/contracts';
import { createBus } from '../src/core/events';
import type { FlightInput, FlightResult } from '../src/core/types';
import { createGame } from '../src/game/session';
import { createSaveStore } from '../src/save/save';
import { createEconomy } from '../src/sim/economy';
import { createWorld } from '../src/sim/world';

function fakeInput(read: () => FlightInput): InputSource & { tap(): void; action(a: InputAction): void } {
  const taps = new Set<() => void>();
  const actions = new Set<(a: InputAction) => void>();
  return {
    device: 'keyboard',
    read,
    setMode() {},
    onTap(fn) { taps.add(fn); return () => taps.delete(fn); },
    onAction(fn) { actions.add(fn); return () => actions.delete(fn); },
    onDevice: () => () => {},
    setAimOrigin() {},
    touchInsets: () => ({ left: 0, right: 0, top: 0, bottom: 0 }),
    tap() { taps.forEach((f) => f()); },
    action(a) { actions.forEach((f) => f(a)); },
  };
}

describe('a flight from launch to results', () => {
  it('runs, pays coins and records the distance', () => {
    const bus = createBus();
    const store = createSaveStore(bus);
    const scores: [number, string | undefined][] = [];
    const input = fakeInput(() => ({ tilt: 0.2, boost: true, aim: null }));
    const game = createGame({
      bus, store, economy: createEconomy(), world: createWorld(), input, seed: 1,
      platform: { inToki: false, score: (m, board) => scores.push([m, board]), achievement() {}, event() {} },
    });
    let ended: FlightResult | null = null;
    bus.on('flight:end', (r) => { ended = r; });
    game.openMenu();
    game.startFlight();
    expect(game.phase).toBe('launch');
    for (let i = 0; i < 20; i++) game.step(SIM_DT);
    input.tap();
    for (let i = 0; i < 20; i++) game.step(SIM_DT);
    input.tap();
    for (let i = 0; i < 60 * 600 && game.phase !== 'results'; i++) game.step(SIM_DT);
    expect(game.phase).toBe('results');
    const result = ended as FlightResult | null;
    expect(result).not.toBeNull();
    expect(result!.summary.distance).toBeGreaterThan(0);
    expect(store.get().coins).toBe(result!.payout.total);
    expect(store.get().best).toBe(result!.summary.distance);
    // The main list, then the list of the rocket that was flown, then the highest climb.
    expect(scores).toEqual([[result!.summary.distance, undefined], [result!.summary.distance, store.get().body], [Math.floor(result!.summary.maxHeight), 'altitude']]);
  });

  it('has a route that ends at the dock', () => {
    expect(ROUTE[0]!.start).toBe(0);
    expect(ROUTE[ROUTE.length - 1]!.end).toBe(DOCK_X);
    for (let i = 1; i < ROUTE.length; i++) expect(ROUTE[i]!.start).toBe(ROUTE[i - 1]!.end);
  });
});
