/**
 * Every number the launch and the flight physics use. A balance pass tunes them here; nothing in
 * src/sim/launch.ts, flight.ts or contact.ts hard-codes a physics value.
 *
 * Units: metres, seconds, radians, m/s, m/s². The rocket's own numbers (launch speed, thrust,
 * fuel, lift, drag, turn rate, …) come from the economy as RocketStats; the values here are the
 * world's rules those numbers plug into. Layer heights, the ceiling, the angle range and the
 * perfect zone live in src/core/constants.ts.
 */

const DEG = Math.PI / 180;

/* ───────────── Launch bars ───────────── */

/** Seconds for the power bar to swing up and back down once (a "full swing"). */
export const POWER_SWING_PERIOD = 1.5;
/** Seconds for the angle needle to swing there and back once; a little slower than power. */
export const ANGLE_SWING_PERIOD = 1.7;
/** Share of the launch speed a tap at power 0 still gives (the catapult always throws). */
export const POWER_MIN_SHARE = 0.45;
/**
 * Power is eased out (1 − (1 − p)^k) before it maps to speed, so the top of the bar is flat and a
 * perfect tap a little below the end beats a sloppy tap at the very end. 1 = linear.
 */
export const POWER_EASE = 2;
/** Middle of the perfect power zone (0..1 on the bar) before the per-launch shift. */
export const POWER_ZONE_CENTER = 0.85;
/** The power zone's centre moves up to this much either way per launch (from the seed). */
export const POWER_ZONE_JITTER = 0.05;
/** The perfect angle zone sits around this launch angle before the per-launch shift. */
export const ANGLE_ZONE_ANGLE = 40 * DEG;
/** The angle zone's centre moves up to this much either way per launch (0..1 of the bar). */
export const ANGLE_ZONE_JITTER = 0.07;
/** Zones never come closer to either end of a bar than this (0..1 of the bar). */
export const ZONE_EDGE_MARGIN = 0.03;

/* ───────────── Stepping ───────────── */

/** Longest physics step; longer steps are split so a slow frame cannot tunnel into the ground. */
export const MAX_SUBSTEP = 1 / 60;

/* ───────────── Air ───────────── */

/** Gravity at stats.gravity = 1 (m/s²). */
export const GRAVITY = 13;
/**
 * Air density (1 = sea level) at the layer borders; linear in between. Thick in the low layer,
 * thinner through the middle, clearly thin above LAYER_HIGH, and thinnest at and above CEILING.
 */
export const AIR_SEA_LEVEL = 1;
export const AIR_AT_MID = 0.8;
export const AIR_AT_HIGH = 0.5;
export const AIR_AT_CEILING = 0.2;
/** Above the ceiling the air keeps thinning to this floor, reached at CEILING + AIR_FLOOR_ABOVE. */
export const AIR_FLOOR = 0.12;
export const AIR_FLOOR_ABOVE = 600;
/**
 * The top of the sky. Above CEILING the rocket is pushed down by this much (m/s²) per metre above it …
 * (Without this, the best way to fly was a steep climb far above the sky, where almost no air
 * slows the rocket, and a long glide with nothing on screen.)
 */
export const CEILING_PUSH = 0.15;
/** … and climbing speed is braked at this rate (per second). */
export const CEILING_DAMP = 1.5;
/**
 * Lift follows density to this power (drag follows it 1:1). Below 1, thin air loses less lift than
 * drag: high up is fast and far, though the wings still hold less than low down.
 */
export const LIFT_DENSITY_EXP = 0.5;

/* ───────────── Lift ───────────── */

/** Lift (m/s²) per unit of lift coefficient at density 1, lift ×1 and speed 1 m/s (see LIFT_SPEED_KNEE). */
export const LIFT_K = 0.0075;
/**
 * Lift grows with speed² up to this speed and only linearly above it, so the rocket stays
 * controllable at 150+ m/s instead of whipping around on the slightest pull (arcade, not real).
 */
export const LIFT_SPEED_KNEE = 160;
/** Angle between nose and flight path at which the wings give their most lift (stall angle). */
export const STALL_ALPHA = 20 * DEG;
/** Past the stall, lift falls off over this much more angle … */
export const STALL_FALLOFF = 15 * DEG;
/** … down to this share of the most lift. */
export const STALL_LIFT_LEFT = 0.3;
/** Cap on the lift's pull (m/s²), so a hard pull at top speed turns sharply but not instantly. */
export const MAX_LIFT_ACCEL = 45;

/* ───────────── Drag ───────────── */

/** Drag (m/s²) per (m/s)² at density 1 and drag ×1, flying straight along the nose. */
export const DRAG_K = 0.000457;
/**
 * Drag share that is always there (the body), and the share that grows with the lift the wings
 * make (× lift coefficient², scaled by the wings, see WING_GLIDE). The best glide (distance per
 * height lost) is LIFT_K / (2 · DRAG_K · √(DRAG_INDUCED · DRAG_BASE)) in thick air for the
 * starter: about 2.1. It is reached at √(GRAVITY / (2 · DRAG_K · best glide)) ≈ 82 m/s (faster than its catapult, so it sinks early on); better
 * wings glide farther but slower, thin air glides farther and faster.
 */
export const DRAG_BASE = 1;
export const DRAG_INDUCED = 15.3;
/**
 * How much bigger wings (stats.lift) improve the best glide: it grows with lift^WING_GLIDE
 * (0 = wings only lift, 0.5 = like real wings). With 0.3, lift ×2.5 glides about 30 % farther.
 */
export const WING_GLIDE = 0.45;
/** Extra drag once the nose is past the stall angle (× how much further sin² of nose against path goes): stalls bleed speed. */
export const DRAG_BROADSIDE = 12;

/* ───────────── Engine and fuel ───────────── */

/** Fuel burnt per second of boost (fuel is counted in seconds, so 1). */
export const FUEL_BURN = 1;

/* ───────────── Steering ───────────── */

/** The nose never points further up or down than this, so the rocket cannot loop. */
export const NOSE_LIMIT = 85 * DEG;
/**
 * The nose stays where the player put it as long as it is within this angle of the flight path.
 * (Pulling it to the path all the time would mean feathering the keys just to glide, and it would
 * make the mouse, which points the nose directly, far stronger than keys and thumbs.)
 * A rocket left alone therefore trails its path by this much, which is a gentle glide.
 */
export const FREE_ALPHA = 12 * DEG;
/**
 * Further from the path than that, the nose is pulled back to that edge at this rate (per second)
 * at stability 0 …
 */
export const SETTLE_RATE_MIN = 1.2;
/** … plus this much at stability 1. Partial tilt weakens the pull by (1 − |tilt|). */
export const SETTLE_RATE_GAIN = 4;
/** Sliding along the ground, the nose lies down onto the slope at this rate (per second). */
export const GROUND_SETTLE_RATE = 4;
/** Below this speed the flight path is not trusted and the nose is left alone. */
export const PATH_MIN_SPEED = 0.5;

/* ───────────── Limits ───────────── */

/** No speed goes above this, whatever is stacked up (m/s). */
export const MAX_SPEED = 420;

/* ───────────── Ground contact ───────────── */

/** Distance (m) to either side used to measure the ground's slope. */
export const SLOPE_PROBE = 1.5;
/** Slowest touchdown (m/s) that can still skip. */
export const SKIP_MIN_SPEED = 16;
/** Each skip keeps this much less of the speed than the one before (× per earlier skip). */
export const SKIP_FADE = 0.9;
/** A skip leaves the ground at this share of the impact angle … */
export const SKIP_BOUNCE_SHARE = 0.8;
/** … but at least this steep (rad), fading with each skip, so it visibly hops. */
export const SKIP_BOUNCE_MIN = 9 * DEG;
/** Slowest touchdown (m/s) that tumbles when steep; slower steep hits just slide. */
export const TUMBLE_MIN_SPEED = 14;
/** A tumble keeps this share of the speed along the ground … */
export const TUMBLE_KEEP = 0.45;
/** … and loses this much per second (m/s²) plus TUMBLE_DRAG × speed per second. */
export const TUMBLE_FRICTION = 10;
export const TUMBLE_DRAG = 0.6;
/** How fast a tumbling rocket spins (rad per metre rolled). */
export const TUMBLE_SPIN = 0.18;
/** A slide keeps this share of the speed along the ground when it touches down. */
export const SLIDE_KEEP = 0.85;
/** Sliding loses this much speed per second (m/s²) on land and on water … */
export const SLIDE_FRICTION_LAND = 5;
export const SLIDE_FRICTION_WATER = 7;
/** … plus this share of the speed per second (grass and spray brake hard at speed). */
export const SLIDE_DRAG = 0.12;
/** While sliding, the rocket lifts off when the push away from the ground exceeds this (m/s²). */
export const LIFTOFF_ACCEL = 1;
/** Airborne time (s) after which the next touchdown counts as a new landing (a new 'touch'). */
export const NEW_LANDING_AFTER = 0.5;
/** The flight ends once the rocket is on the ground and slower than this (m/s). */
export const STOP_SPEED = 1;

/* ───────────── Orbit (2.0) ───────────── */

/**
 * On a flight through the Sky Gate the top of the sky opens: above CEILING the air thins to nothing
 * at SPACE_Y and gravity fades to this share of its strength, so space is a long, slow arc.
 */
export const SPACE_GRAVITY = 0.4;
/** The gate throws the rocket so that, without air or engine, it would top out at this height (m). */
export const GATE_APEX = 2900;
/** Forward speed after the gate, at least and at most (m/s). */
export const GATE_VX_MIN = 160;
export const GATE_VX_MAX = 240;
/** Hitting a rock keeps this share of the speed, and the rocket spins out of control for ROCK_STUN s at ROCK_SPIN rad/s. */
export const ROCK_KEEP = 0.6;
export const ROCK_STUN = 0.8;
export const ROCK_SPIN = 6;
/** How close (m) the rocket's middle may come to a rock's surface before it hits. */
export const ROCKET_RADIUS = 3.5;
