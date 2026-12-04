import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createReveal, type Step } from '../src/ui/results/reveal';

const list = (log: string[], n = 5): Step[] =>
  Array.from({ length: n }, (_, i) => ({ wait: 100 * (i + 1), run: (instant: boolean) => void log.push(`${i}${instant ? '!' : ''}`) }));

describe('the results reveal', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('runs the steps in order, each after its wait', () => {
    const log: string[] = [];
    const done = vi.fn();
    const r = createReveal();
    r.start(list(log, 3), done);
    vi.advanceTimersByTime(99);
    expect(log).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(log).toEqual(['0']);
    vi.advanceTimersByTime(200);
    expect(log).toEqual(['0', '1']);
    expect(r.running).toBe(true);
    vi.advanceTimersByTime(300);
    expect(log).toEqual(['0', '1', '2']);
    expect(r.running).toBe(false);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('a skip at any moment still runs every step exactly once', () => {
    // The player got stuck when a tap during a wait lost the step that was waiting (the card with the buttons).
    for (let t = 0; t <= 1600; t += 50) {
      const log: string[] = [];
      const done = vi.fn();
      const r = createReveal();
      r.start(list(log), done);
      vi.advanceTimersByTime(t);
      r.skip();
      vi.advanceTimersByTime(5000);
      expect(log.map((x) => x.replace('!', '')), `skip after ${t} ms`).toEqual(['0', '1', '2', '3', '4']);
      expect(done, `skip after ${t} ms`).toHaveBeenCalledTimes(1);
      expect(r.skip()).toBe(false);
    }
  });

  it('a step that throws does not stop the rest', () => {
    const log: string[] = [];
    const steps = list(log, 4);
    steps[1] = { wait: 10, run: () => { throw new Error('boom'); } };
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const done = vi.fn();
    createReveal().start(steps, done);
    vi.advanceTimersByTime(5000);
    expect(log).toEqual(['0', '2', '3']);
    expect(done).toHaveBeenCalledTimes(1);
    quiet.mockRestore();
  });

  it('stop drops what is left, and starting again starts from the top', () => {
    const log: string[] = [];
    const done = vi.fn();
    const r = createReveal();
    r.start(list(log), done);
    vi.advanceTimersByTime(150);
    r.stop();
    vi.advanceTimersByTime(5000);
    expect(log).toEqual(['0']);
    expect(done).not.toHaveBeenCalled();
    r.start(list(log, 2));
    r.skip();
    expect(log).toEqual(['0', '0!', '1!']);
  });

  it('without waits (reduced motion) the steps still run one by one', () => {
    const log: string[] = [];
    createReveal(() => true).start(list(log, 3));
    vi.advanceTimersByTime(50);
    expect(log).toEqual(['0', '1', '2']);
  });
});
