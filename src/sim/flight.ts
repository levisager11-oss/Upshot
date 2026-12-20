/**
 * Flight physics: an arcade glider with a rocket engine. Keeps the contract
 * createFlightSim(config): FlightSim.
 *
 * Each step: gravity; thrust along the nose while boosting (fading above LAYER_HIGH to nothing at
 * CEILING); lift across and drag against the flight path, both scaling with air density and with
 * the angle between nose and path, so nose a little up glides, nose too high stalls and bleeds
 * speed, nose down dives. On the ground the rocket skips, tumbles or slides (contact.ts).
 *
 * Pure and deterministic: no randomness, no Math.sin/cos/atan2 (see contact.ts), the same inputs
 * give the same flight on every device. Every number is in src/data/tuning.ts.
 */
import { CEILING, LAYER_HIGH, LAYER_MID, ORBIT_CEILING, SPACE_Y, layerAt } from '../core/constants';
import type { FlightConfig, FlightSim } from '../core/contracts';
import type { EndReason, FlightInput, FlightState, RocketStats, SimEvent } from '../core/types';
import {
  AIR_AT_CEILING,
  CEILING_DAMP,
  CEILING_PUSH,
  AIR_AT_HIGH,
  AIR_AT_MID,
  AIR_FLOOR,
  AIR_FLOOR_ABOVE,
  AIR_SEA_LEVEL,
  DRAG_BASE,
  DRAG_BROADSIDE,
  DRAG_INDUCED,
  DRAG_K,
  FUEL_BURN,
  GRAVITY,
  LIFT_DENSITY_EXP,
  LIFT_K,
  LIFT_SPEED_KNEE,
  LIFTOFF_ACCEL,
  MAX_LIFT_ACCEL,
  MAX_SPEED,
  MAX_SUBSTEP,
  NEW_LANDING_AFTER,
  NOSE_LIMIT,
  PATH_MIN_SPEED,
  FREE_ALPHA,
  GROUND_SETTLE_RATE,
  SETTLE_RATE_GAIN,
  SETTLE_RATE_MIN,
  SLIDE_DRAG,
  SLIDE_FRICTION_LAND,
  SLIDE_FRICTION_WATER,
  STALL_ALPHA,
  STALL_FALLOFF,
  STALL_LIFT_LEFT,
  STOP_SPEED,
  TUMBLE_DRAG,
  TUMBLE_FRICTION,
  TUMBLE_SPIN,
  WING_GLIDE,
  ROCK_SPIN,
  SPACE_GRAVITY,
} from '../data/tuning';
import { BOOSTER_THRUST, BOOSTER_TIME, CHUTE_ANGLE, CHUTE_KEEP, FLOATS_HOP, SOLAR_HIGH, SOLAR_LOW, SOLAR_SPACE, SPARE_LIGHTER, SPARE_SHARE } from '../data/parts';
import { dangleDiff, datan2, dcos, dpow, dsin, fadeAfter, groundSlope, touchdown, type Velocity } from './contact';

/**
 * Air density at height y (1 = sea level). In orbit (a flight through the Sky Gate) the air above
 * the ceiling thins on to nothing at SPACE_Y instead of stopping at a floor.
 */
export function airDensity(y: number, orbit = false): number {
  if (y <= 0) return AIR_SEA_LEVEL;
  if (y < LAYER_MID) return AIR_SEA_LEVEL + (AIR_AT_MID - AIR_SEA_LEVEL) * (y / LAYER_MID);
  if (y < LAYER_HIGH) return AIR_AT_MID + (AIR_AT_HIGH - AIR_AT_MID) * ((y - LAYER_MID) / (LAYER_HIGH - LAYER_MID));
  if (y < CEILING) return AIR_AT_HIGH + (AIR_AT_CEILING - AIR_AT_HIGH) * ((y - LAYER_HIGH) / (CEILING - LAYER_HIGH));
  if (orbit) return y >= SPACE_Y ? 0 : AIR_AT_CEILING * ((SPACE_Y - y) / (SPACE_Y - CEILING));
  const t = (y - CEILING) / AIR_FLOOR_ABOVE;
  return t >= 1 ? AIR_FLOOR : AIR_AT_CEILING + (AIR_FLOOR - AIR_AT_CEILING) * t;
}

/**
 * Engine power at height y: 1 up to LAYER_HIGH, falling linearly to `thinAir` at CEILING (exactly 0
 * for most bodies). In orbit it comes back above the ceiling and is full again in space.
 */
export function enginePowerAt(y: number, thinAir = 0, orbit = false): number {
  let p: number;
  if (y <= LAYER_HIGH) p = 1;
  else if (y >= CEILING) p = thinAir;
  else p = thinAir + (1 - thinAir) * ((CEILING - y) / (CEILING - LAYER_HIGH));
  if (orbit && y > CEILING) {
    const back = y >= SPACE_Y ? 1 : (y - CEILING) / (SPACE_Y - CEILING);
    if (back > p) p = back;
  }
  return p;
}

/** Share of gravity at height y: 1, fading to SPACE_GRAVITY between the ceiling and space in orbit. */
export function gravityAt(y: number, orbit = false): number {
  if (!orbit || y <= CEILING) return 1;
  if (y >= SPACE_Y) return SPACE_GRAVITY;
  return 1 + (SPACE_GRAVITY - 1) * ((y - CEILING) / (SPACE_Y - CEILING));
}

/** Fuel (s per s) the solar wings make with the engine off at height y. */
export function solarAt(y: number, orbit = false): number {
  if (orbit && y >= SPACE_Y) return SOLAR_SPACE;
  const t = y <= 0 ? 0 : y >= CEILING ? 1 : y / CEILING;
  return SOLAR_LOW + (SOLAR_HIGH - SOLAR_LOW) * t;
}

/** How much the wings lift, by the angle between nose and flight path (−1..1 around the stall). */
export function liftCoefficient(alpha: number): number {
  const a = alpha < 0 ? -alpha : alpha;
  const sign = alpha < 0 ? -1 : 1;
  if (a <= STALL_ALPHA) return alpha / STALL_ALPHA;
  let c: number;
  if (a <= STALL_ALPHA + STALL_FALLOFF) c = 1 - (1 - STALL_LIFT_LEFT) * ((a - STALL_ALPHA) / STALL_FALLOFF);
  else c = STALL_LIFT_LEFT;
  // Flying backwards or sideways (past 90°) the wings give less and less.
  const HALF_PI = 1.5707963267948966;
  if (a > HALF_PI) c *= (3.141592653589793 - a) / HALF_PI;
  return sign * c;
}

const STALL_SIN2 = dsin(STALL_ALPHA) * dsin(STALL_ALPHA);

export function createFlightSim(config: FlightConfig): FlightSim {
  const stats: RocketStats = config.stats;
  const terrain = config.terrain;
  const launch = config.launch;
  const has = (part: (typeof stats.parts)[number]): boolean => stats.parts.includes(part);
  /** The spare tank's share of the tank (0 without one). */
  const spareSize = has('sparetank') ? stats.fuelCapacity * (SPARE_SHARE / (1 + SPARE_SHARE)) : 0;
  /** Weight: lighter once the spare tank has dropped off. */
  let weight = stats.gravity;
  const s: FlightState = {
    t: 0,
    x: config.startX,
    y: config.startY,
    vx: dcos(launch.angle) * launch.speed,
    vy: dsin(launch.angle) * launch.speed,
    angle: launch.angle,
    speed: launch.speed,
    fuel: stats.fuelCapacity,
    fuelCapacity: stats.fuelCapacity,
    boosting: false,
    enginePower: enginePowerAt(config.startY, stats.thinAir),
    grounded: false,
    tumbling: false,
    layer: layerAt(config.startY),
    skips: 0,
    maxY: config.startY,
    maxSpeed: launch.speed,
    ended: false,
    endReason: null,
    orbit: false,
    inSpace: false,
    stun: 0,
    booster: has('booster') ? BOOSTER_TIME : 0,
    spare: spareSize,
    chuteUsed: false,
    waterSkips: 0,
    boosted: false,
  };
  let events: SimEvent[] = [];
  /** Seconds in the air since the ground was last touched (a new landing after NEW_LANDING_AFTER). */
  let airTime = 1e9;
  /** 'touch' was already said for the landing in progress. */
  let touchSaid = false;
  const v: Velocity = { vx: 0, vy: 0 };
  // Induced drag grows with lift² over the wings' size; see WING_GLIDE in tuning.ts.
  const induced = DRAG_INDUCED * dpow(stats.lift > 0.01 ? stats.lift : 0.01, 2 - 2 * WING_GLIDE);

  const finish = (reason: EndReason): void => {
    if (s.boosting) {
      s.boosting = false;
      events.push({ type: 'boost', on: false });
    }
    s.ended = true;
    s.endReason = reason;
  };

  const capSpeed = (): void => {
    const sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    if (sp > MAX_SPEED) {
      s.vx *= MAX_SPEED / sp;
      s.vy *= MAX_SPEED / sp;
    }
    if (!(sp === sp)) {
      // Never happens with sane stats; a broken number must not freeze the game.
      s.vx = 0;
      s.vy = 0;
    }
  };

  const stepOnce = (dt: number, input: FlightInput): void => {
    s.t += dt;
    const rho = airDensity(s.y, s.orbit);
    s.enginePower = enginePowerAt(s.y, stats.thinAir, s.orbit);
    const speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    const pathKnown = speed > PATH_MIN_SPEED;
    const path = pathKnown ? datan2(s.vy, s.vx) : s.angle;
    const slope = s.grounded ? groundSlope(terrain, s.x) : 0;

    /* Steering */
    if (s.tumbling) {
      s.angle -= TUMBLE_SPIN * speed * dt;
    } else if (s.stun > 0) {
      // Knocked by a rock: spinning, no control for a moment.
      s.stun = Math.max(0, s.stun - dt);
      s.angle += ROCK_SPIN * dt;
      if (s.angle > 3.141592653589793) s.angle -= 6.283185307179586;
      if (s.stun === 0) {
        // Come out of the spin with the nose near the flight path.
        s.angle = pathKnown ? path : 0;
      }
    } else {
      const maxTurn = stats.turnRate * dt;
      // The mouse steers through the same tilt as keys and thumbs (full tilt until the nose is
      // on the pointer), so no way of steering turns faster or escapes the pull back to the path.
      let tilt: number;
      if (input.aim !== null && input.aim === input.aim) {
        const want = input.aim > NOSE_LIMIT ? NOSE_LIMIT : input.aim < -NOSE_LIMIT ? -NOSE_LIMIT : input.aim;
        tilt = maxTurn > 0 ? (want - s.angle) / maxTurn : 0;
      } else tilt = input.tilt === input.tilt ? input.tilt : 0;
      tilt = tilt > 1 ? 1 : tilt < -1 ? -1 : tilt;
      s.angle += tilt * maxTurn;
      if (s.grounded) {
        // Sliding: the nose lies down onto the slope.
        const rate = GROUND_SETTLE_RATE * (1 - (tilt < 0 ? -tilt : tilt)) * dt;
        s.angle += dangleDiff(s.angle, slope) * (rate / (1 + rate));
      } else if (pathKnown) {
        // In the air the nose is free near the flight path and pulled back when it strays further
        // (backward-Euler form, stable for any step length).
        const off = dangleDiff(s.angle, path);
        const over = off > FREE_ALPHA ? off - FREE_ALPHA : off < -FREE_ALPHA ? off + FREE_ALPHA : 0;
        // In orbit the thin air (and in space no air at all) leaves the nose where it is put.
        const grip = s.orbit && rho < AIR_AT_CEILING ? rho / AIR_AT_CEILING : 1;
        if (over !== 0 && grip > 0) {
          const rate = (SETTLE_RATE_MIN + SETTLE_RATE_GAIN * stats.stability) * (1 - (tilt < 0 ? -tilt : tilt)) * dt * grip;
          s.angle += over * (rate / (1 + rate));
        }
      }
      if (s.angle > NOSE_LIMIT) s.angle = NOSE_LIMIT;
      else if (s.angle < -NOSE_LIMIT) s.angle = -NOSE_LIMIT;
    }

    /* Forces (as accelerations) */
    let ax = 0;
    let ay = -GRAVITY * weight * gravityAt(s.y, s.orbit);
    // The top of the sky: above the ceiling the rocket is pushed back down, harder the higher it
    // is, and climbing speed is swallowed. A zoom far above the sky gains nothing; levelling off
    // under the ceiling is the way to fly high. (On a flight through the Sky Gate the top is far up in space.)
    const top = s.orbit ? ORBIT_CEILING : CEILING;
    if (s.y > top) {
      ay -= CEILING_PUSH * (s.y - top);
      if (s.vy > 0) ay -= CEILING_DAMP * s.vy;
    }
    const wantBoost = input.boost && s.fuel > 0 && !s.tumbling && s.stun === 0;
    if (wantBoost !== s.boosting) {
      s.boosting = wantBoost;
      events.push({ type: 'boost', on: wantBoost });
    }
    if (wantBoost) {
      s.boosted = true;
      const burn = FUEL_BURN * stats.burn * (s.inSpace ? stats.spaceBurn : 1) * dt;
      const share = s.fuel >= burn ? 1 : s.fuel / burn;
      s.fuel -= burn * share;
      if (s.fuel < 1e-9) s.fuel = 0;
      const a = stats.thrust * s.enginePower * share;
      ax += a * dcos(s.angle);
      ay += a * dsin(s.angle);
      if (s.fuel === 0) events.push({ type: 'fuelEmpty' });
    } else if (has('solar') && !s.tumbling && s.fuel < s.fuelCapacity) {
      s.fuel = Math.min(s.fuelCapacity, s.fuel + solarAt(s.y, s.orbit) * dt);
    }
    // The spare tank is burnt first; once it is empty it drops off and the rocket is lighter.
    if (s.spare > 0) {
      const base = s.fuelCapacity - spareSize;
      s.spare = Math.max(0, s.fuel - base);
      if (s.spare <= 1e-9) {
        s.spare = 0;
        s.fuelCapacity = base;
        weight = stats.gravity * SPARE_LIGHTER;
        events.push({ type: 'drop', part: 'sparetank' });
      }
    }
    // The booster part fires by itself off the catapult, then drops off.
    if (s.booster > 0) {
      s.booster = Math.max(0, s.booster - dt);
      if (!s.tumbling && !s.grounded) {
        ax += BOOSTER_THRUST * dcos(s.angle);
        ay += BOOSTER_THRUST * dsin(s.angle);
      }
      if (s.booster === 0 || s.tumbling) {
        s.booster = 0;
        events.push({ type: 'drop', part: 'booster' });
      }
    }
    if (pathKnown) {
      const ux = s.vx / speed;
      const uy = s.vy / speed;
      const alpha = s.tumbling ? 0 : dangleDiff(path, s.angle);
      const cl = liftCoefficient(alpha);
      const knee = speed < LIFT_SPEED_KNEE ? speed : LIFT_SPEED_KNEE;
      let lift = LIFT_K * stats.lift * dpow(rho, LIFT_DENSITY_EXP) * speed * knee * cl;
      // In orbit, above the top of the sky the wings fade out fast: the edge of space is no place
      // to glide (falling back through it is a re-entry, not a long surf on almost no air).
      if (s.orbit && s.y > CEILING) {
        const r = rho / AIR_AT_CEILING;
        lift *= r * r * r;
      }
      // The wings' drag follows the lift they really give: when the pull is capped, so is its drag.
      let clUsed = cl;
      if (lift > MAX_LIFT_ACCEL) {
        clUsed = (cl * MAX_LIFT_ACCEL) / lift;
        lift = MAX_LIFT_ACCEL;
      } else if (lift < -MAX_LIFT_ACCEL) {
        clUsed = (cl * -MAX_LIFT_ACCEL) / lift;
        lift = -MAX_LIFT_ACCEL;
      }
      // Past the stall the rocket flies more and more sideways to the air and bleeds speed.
      const side = dsin(alpha);
      const broadside = side * side - STALL_SIN2;
      const shape = DRAG_BASE + induced * clUsed * clUsed + (broadside > 0 ? DRAG_BROADSIDE * broadside : 0);
      let drag = DRAG_K * stats.drag * rho * speed * speed * shape;
      // Drag can stop the rocket but never push it backwards within one step.
      if (drag * dt > speed) drag = speed / dt;
      ax += -uy * lift - ux * drag;
      ay += ux * lift - uy * drag;
    }

    if (s.grounded) {
      /* On the ground: slide or tumble along it, or lift off */
      const tx = dcos(slope);
      const ty = dsin(slope);
      const an = -ty * ax + tx * ay;
      if (!s.tumbling && an > LIFTOFF_ACCEL) {
        s.grounded = false;
        airTime = 0;
        s.vx += ax * dt;
        s.vy += ay * dt;
        capSpeed();
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      } else {
        let vt = s.vx * tx + s.vy * ty;
        vt += (tx * ax + ty * ay) * dt;
        const avt = vt < 0 ? -vt : vt;
        const friction = s.tumbling
          ? TUMBLE_FRICTION + TUMBLE_DRAG * avt
          : (terrain.surfaceAt(s.x) === 'water' ? SLIDE_FRICTION_WATER : SLIDE_FRICTION_LAND) + SLIDE_DRAG * avt;
        const loss = friction * dt;
        vt = avt <= loss ? 0 : vt - (vt < 0 ? -loss : loss);
        s.vx = vt * tx;
        s.vy = vt * ty;
        capSpeed();
        s.x += s.vx * dt;
        s.y = terrain.groundHeight(s.x);
      }
    } else {
      /* In the air */
      airTime += dt;
      s.vx += ax * dt;
      s.vy += ay * dt;
      capSpeed();
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const ground = terrain.groundHeight(s.x);
      if (s.y <= ground) {
        s.y = ground;
        if (airTime > NEW_LANDING_AFTER) touchSaid = false;
        v.vx = s.vx;
        v.vy = s.vy;
        const inVx = s.vx;
        const inVy = s.vy;
        const hit = touchdown(v, s.x, terrain, stats, s.skips);
        s.vx = v.vx;
        s.vy = v.vy;
        if (hit.kind === 'tumble' && has('chute') && !s.chuteUsed) {
          // The parachute pops: instead of tumbling, the rocket bounces on, slower.
          s.chuteUsed = true;
          const keep = Math.sqrt(inVx * inVx + inVy * inVy) * CHUTE_KEEP;
          const up = groundSlope(terrain, s.x) + CHUTE_ANGLE;
          s.vx = dcos(up) * keep;
          s.vy = dsin(up) * keep;
          s.y = ground + 0.05;
          s.angle = up;
          airTime = 0;
          touchSaid = false;
          events.push({ type: 'chute', x: s.x, y: s.y });
        } else if (hit.kind === 'skip') {
          // Some bodies get fuel back from a skip, a little less each time.
          if (stats.skipFuel > 0) s.fuel = Math.min(s.fuelCapacity, s.fuel + stats.skipFuel * fadeAfter(s.skips));
          if (hit.surface === 'water') {
            s.waterSkips += 1;
            // Floats: every skip off the water hops up a little.
            if (has('floats')) s.vy += FLOATS_HOP;
          }
          s.skips += 1;
          touchSaid = false;
          airTime = 0;
          events.push({ type: 'skip', x: s.x, y: s.y, speed: hit.speed, surface: hit.surface, count: s.skips });
        } else if (hit.kind === 'tumble') {
          s.grounded = true;
          s.tumbling = true;
          if (s.boosting) {
            s.boosting = false;
            events.push({ type: 'boost', on: false });
          }
          events.push({ type: 'tumble', x: s.x, y: s.y, speed: hit.speed, surface: hit.surface });
        } else {
          s.grounded = true;
          if (!touchSaid) {
            touchSaid = true;
            events.push({ type: 'touch', x: s.x, y: s.y, speed: hit.speed, surface: hit.surface });
          }
        }
      }
    }

    s.speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    if (s.y > s.maxY) s.maxY = s.y;
    if (s.speed > s.maxSpeed) s.maxSpeed = s.speed;
    const layer = layerAt(s.y);
    if (layer !== s.layer) {
      events.push({ type: 'layer', from: s.layer, to: layer });
      s.layer = layer;
    }
    // In and out of space (a few metres apart, so hovering at the edge does not flicker).
    if (s.orbit) {
      const inSpace = s.inSpace ? s.y > SPACE_Y - 5 : s.y >= SPACE_Y;
      if (inSpace !== s.inSpace) {
        s.inSpace = inSpace;
        events.push({ type: 'space', on: inSpace });
      }
    }
    if (s.grounded && s.speed < STOP_SPEED && !s.boosting) finish(s.tumbling ? 'tumbled' : 'stopped');
  };

  return {
    state: s,
    step(dt, input) {
      if (s.ended || !(dt > 0)) return;
      const n = dt > MAX_SUBSTEP ? Math.ceil(dt / MAX_SUBSTEP - 1e-9) : 1;
      const h = dt / n;
      for (let i = 0; i < n && !s.ended; i++) stepOnce(h, input);
    },
    addFuel(seconds) {
      if (!(seconds > 0) || s.ended) return;
      s.fuel = Math.min(s.fuelCapacity, s.fuel + seconds);
    },
    push(speed) {
      if (!(speed === speed) || s.ended) return;
      const sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
      if (sp > PATH_MIN_SPEED) {
        s.vx += (s.vx / sp) * speed;
        s.vy += (s.vy / sp) * speed;
      } else {
        s.vx += dcos(s.angle) * speed;
        s.vy += dsin(s.angle) * speed;
      }
      capSpeed();
      s.speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
      if (s.speed > s.maxSpeed) s.maxSpeed = s.speed;
    },
    end(reason) {
      if (s.ended) return;
      finish(reason);
    },
    enterOrbit(vx, vy) {
      if (s.ended || !(vx === vx) || !(vy === vy)) return;
      s.orbit = true;
      s.grounded = false;
      s.tumbling = false;
      s.stun = 0;
      s.vx = vx;
      s.vy = vy;
      capSpeed();
      s.speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
      if (s.speed > s.maxSpeed) s.maxSpeed = s.speed;
      s.angle = datan2(s.vy, s.vx);
      s.fuel = s.fuelCapacity;
    },
    knock(keep, stun) {
      if (s.ended || s.grounded) return;
      const k = keep > 0 && keep <= 1 ? keep : 1;
      s.vx *= k;
      s.vy *= k;
      s.speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
      if (stun > 0) {
        s.stun = stun;
        if (s.boosting) {
          s.boosting = false;
          events.push({ type: 'boost', on: false });
        }
      }
    },
    fillTank() {
      if (!s.ended) s.fuel = s.fuelCapacity;
    },
    nudge(dvx, dvy) {
      if (s.ended || s.grounded || !(dvx === dvx) || !(dvy === dvy)) return;
      s.vx += dvx;
      s.vy += dvy;
      capSpeed();
      s.speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    },
    drainEvents() {
      const out = events;
      events = [];
      return out;
    },
  };
}
