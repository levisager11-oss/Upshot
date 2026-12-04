/**
 * A staged reveal: steps run one after another with a wait before each; skip() runs everything
 * still to come at once. Every step runs exactly once, whatever happens: a skip in the middle of a
 * wait must not lose the step that was waiting, and a step that throws must not stop the rest.
 */
export interface Step {
  /** Milliseconds after the previous step. */
  wait: number;
  run(instant: boolean): void;
}

export interface Reveal {
  /** Starts over with these steps. `done` is called once all of them have run. */
  start(steps: Step[], done?: () => void): void;
  /** Runs the steps still to come right away. False when there was nothing left to skip. */
  skip(): boolean;
  /** Drops the steps still to come without running them. */
  stop(): void;
  readonly running: boolean;
}

export function createReveal(noWait: () => boolean = () => false): Reveal {
  let steps: Step[] = [];
  let at = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let done: (() => void) | undefined;

  const run = (instant: boolean): void => {
    const step = steps[at++]!;
    try {
      step.run(instant);
    } catch (e) {
      console.error(e);
    }
  };
  const finish = (): void => {
    running = false;
    const f = done;
    done = undefined;
    f?.();
  };
  const next = (): void => {
    if (at >= steps.length) {
      finish();
      return;
    }
    // The step is only taken off the list when it runs, so a skip during the wait still runs it.
    timer = setTimeout(() => {
      run(false);
      next();
    }, noWait() ? 0 : steps[at]!.wait);
  };

  return {
    start(list, whenDone) {
      clearTimeout(timer);
      steps = list;
      at = 0;
      done = whenDone;
      running = true;
      next();
    },
    skip() {
      if (!running) return false;
      clearTimeout(timer);
      while (at < steps.length) run(true);
      finish();
      return true;
    },
    stop() {
      clearTimeout(timer);
      running = false;
      done = undefined;
    },
    get running() {
      return running;
    },
  };
}
