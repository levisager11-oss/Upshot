/**
 * How the rocket is drawn near and on the ground. The flight physics treats the rocket as a
 * point, so drawn as it is the body would sink half into the ground, and a tumble would spin it
 * on the spot. This turns the physics' numbers into a picture that holds together:
 *
 * - near the ground the rocket is lifted so its lowest part just touches when the physics lands;
 * - sliding, it rests on its belly;
 * - tumbling, it goes end over end as far as it really travels (it rolls, it does not spin on the
 *   spot), rides up on its nose and tail as it does, and at the end falls flat and lies still.
 *
 * Only the picture: nothing here feeds back into the flight.
 */

/** The rocket as it is drawn (metres on screen, hero scale included). */
export interface GroundShape {
  /** Centre to nose (or tail), whichever is further. */
  half: number;
  /** Centre down to the lowest part of the body lying flat. */
  belly: number;
}

export interface GroundInput {
  /** Where the physics has the rocket. */
  x: number;
  y: number;
  angle: number;
  /** Ground height and slope (rad) under it. */
  ground: number;
  slope: number;
  grounded: boolean;
  tumbling: boolean;
  /** The flight is over: nothing moves any more except the rocket settling. */
  ended: boolean;
}

export interface GroundPose {
  /** Where to draw the rocket's centre. */
  y: number;
  /** Its angle in the play plane. */
  angle: number;
  /** A little lean towards or away from the camera while it tumbles. */
  lean: number;
  /** Lying still after a tumble. */
  resting: boolean;
}

export interface GroundPoser {
  /** A new flight. */
  reset(): void;
  update(dt: number, input: GroundInput, shape: GroundShape): GroundPose;
}

/** Tumbling end over end, the rocket turns half a turn for about each of its lengths travelled. */
const ROLL_LIVELINESS = 1.1;
/** How strongly the ground carries the turning along with the travel (per second, at speed). */
const GRIP = 14;
/** Below this speed (m/s) the grip fades and the rocket's own weight takes over. */
const GRIP_SPEED = 5;
/** Turning that is left dies away at this rate once the rocket is slow (per second). */
const SETTLE_DAMPING = 2.2;
/** How hard its weight pulls a leaning rocket flat (rad/s² at 45°). */
const TOPPLE = 26;
/** Slower than this (m/s) the rocket no longer goes over its nose or tail: it flops and stays. */
const FLOP_SPEED = 3;
/** A flop bounces back with this share of its turning, and lies still below REST_SPIN (rad/s). */
const FLOP_BOUNCE = 0.28;
const REST_SPIN = 1.1;
/** The lift near the ground fades out over this many clearances of height. */
const LIFT_REACH = 2.5;
/** How fast the drawn lift follows the wanted one (per second): hides the few jumps there are. */
const LIFT_FOLLOW = 30;

const PI = Math.PI;

/** Height the centre needs above the ground for a body at `rel` to the ground to just touch it. */
export function clearance(rel: number, shape: GroundShape): number {
  return shape.belly * Math.abs(Math.cos(rel)) + shape.half * Math.abs(Math.sin(rel));
}

const smooth01 = (t: number): number => {
  const c = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return c * c * (3 - 2 * c);
};

export function createGroundPoser(): GroundPoser {
  let tumbling = false;
  let angle = 0;
  let spin = 0;
  let lastX = 0;
  let dir = 1;
  let resting = false;
  let lift = 0;
  let armed = false;
  let first = true;
  const out: GroundPose = { y: 0, angle: 0, lean: 0, resting: false };

  return {
    reset() {
      tumbling = false;
      resting = false;
      spin = 0;
      lift = 0;
      armed = false;
      first = true;
    },
    update(dt, s, shape) {
      const height = Math.max(0, s.y - s.ground);
      let lean = 0;

      if (s.tumbling) {
        if (!tumbling) {
          // The tumble begins as the rocket hit: no jump in the picture.
          tumbling = true;
          resting = false;
          angle = s.angle;
          lastX = s.x;
          spin = 0;
          dir = 1;
        }
        const dx = s.ended ? 0 : s.x - lastX;
        lastX = s.x;
        if (dx !== 0) dir = dx < 0 ? -1 : 1;
        if (dt > 0 && !resting) {
          const speed = Math.abs(dx) / dt;
          // Rolling: half a turn per length, forwards (nose down when going right).
          const roll = (-dir * speed * PI * ROLL_LIVELINESS) / (2 * shape.half);
          const grip = GRIP * Math.min(1, speed / GRIP_SPEED) + SETTLE_DAMPING;
          let rel = angle - s.slope;
          // Its weight pulls it flat, whichever way it leans (and off dead upright, onwards).
          const pull = -TOPPLE * Math.sin(2 * rel) - (Math.abs(Math.cos(rel)) < 0.05 ? dir * 0.8 : 0);
          // (Backward Euler on the grip, so a long frame cannot overshoot.)
          spin = (spin + (grip * roll + pull) * dt) / (1 + grip * dt);
          const before = Math.sin(rel);
          rel += spin * dt;
          const onwards = spin * -dir > 0;
          if ((speed < FLOP_SPEED || !onwards) && before !== 0 && Math.sin(rel) * before <= 0) {
            // Too slow to go over (or falling back): it lands flat, bounces a little, and lies still.
            rel = Math.round(rel / PI) * PI;
            spin = Math.abs(spin) < REST_SPIN ? 0 : -spin * FLOP_BOUNCE;
            if (spin === 0) resting = true;
          }
          angle = rel + s.slope;
          lean = Math.sin(rel * 1.3) * 0.22 * Math.min(1, speed / 12);
        }
      } else {
        tumbling = false;
        resting = false;
        angle = s.angle;
      }

      // Lift: all of it on the ground, fading out with height so the touch-down has no jump.
      const need = clearance(angle - s.slope, shape);
      // After the launch the rocket is left alone until it has been clear of the ground once
      // (or comes back down), so nothing moves it as it leaves the catapult.
      if (!armed && (s.grounded || height > need * LIFT_REACH)) armed = true;
      const want = s.grounded ? need : armed ? need * (1 - smooth01(height / (need * LIFT_REACH))) : 0;
      if (first || s.tumbling) lift = want;
      else lift += (want - lift) * (1 - Math.exp(-LIFT_FOLLOW * Math.max(0, dt)));
      first = false;

      out.y = s.y + lift;
      out.angle = angle;
      out.lean = lean;
      out.resting = resting;
      return out;
    },
  };
}
