import { beforeAll, describe, expect, it } from 'vitest';

// A tap handled on pointerdown (closing Settings or Missions from outside, skipping the results or the
// ending) must not also press what is under the finger when the browser's click for that tap arrives.
type Kit = typeof import('../src/ui/kit/dom');
let kit: Kit;
const win = new EventTarget();

beforeAll(async () => {
  (globalThis as { window?: unknown }).window = win;
  kit = await import('../src/ui/kit/dom');
});

const fire = (type: string): boolean => {
  const e = new Event(type, { cancelable: true });
  win.dispatchEvent(e);
  return e.defaultPrevented;
};

describe('dropClick', () => {
  it('drops the click of the press that skipped or closed something', () => {
    fire('pointerdown');
    kit.dropClick();
    expect(fire('click')).toBe(true);
  });

  it('drops only that one click', () => {
    fire('pointerdown');
    kit.dropClick();
    fire('click');
    expect(fire('click')).toBe(false);
  });

  it('never reaches the next press or a key', () => {
    kit.dropClick();
    fire('pointerdown');
    expect(fire('click')).toBe(false);
    kit.dropClick();
    fire('keydown');
    expect(fire('click')).toBe(false);
  });
});
