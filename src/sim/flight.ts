// STAND-IN (package 1 replaces this file). Keeps the contract: createFlightSim(config): FlightSim.
// Simple ballistic flight with thrust and drag; any touchdown slides to a stop.
import { CEILING, LAYER_HIGH, layerAt } from '../core/constants';
import type { FlightConfig, FlightSim } from '../core/contracts';
import { angleDiff, clamp, clamp01 } from '../core/math';
import type { FlightState, SimEvent } from '../core/types';

export function createFlightSim(config: FlightConfig): FlightSim {
  const { stats, terrain, launch } = config;
  const s: FlightState = {
    t: 0,
    x: config.startX,
    y: config.startY,
    vx: Math.cos(launch.angle) * launch.speed,
    vy: Math.sin(launch.angle) * launch.speed,
    angle: launch.angle,
    speed: launch.speed,
    fuel: stats.fuelCapacity,
    fuelCapacity: stats.fuelCapacity,
    boosting: false,
    enginePower: 1,
    grounded: false,
    tumbling: false,
    layer: layerAt(config.startY),
    skips: 0,
    maxY: config.startY,
    maxSpeed: launch.speed,
    ended: false,
    endReason: null,
  };
  let events: SimEvent[] = [];
  return {
    state: s,
    step(dt, input) {
      if (s.ended) return;
      s.t += dt;
      const want = input.aim ?? s.angle + input.tilt * stats.turnRate * dt;
      s.angle += clamp(angleDiff(s.angle, want), -stats.turnRate * dt, stats.turnRate * dt);
      s.enginePower = 1 - clamp01((s.y - LAYER_HIGH) / (CEILING - LAYER_HIGH));
      const boosting = input.boost && s.fuel > 0 && !s.grounded;
      if (boosting !== s.boosting) events.push({ type: 'boost', on: boosting });
      s.boosting = boosting;
      if (boosting) {
        s.fuel = Math.max(0, s.fuel - dt);
        s.vx += Math.cos(s.angle) * stats.thrust * s.enginePower * dt;
        s.vy += Math.sin(s.angle) * stats.thrust * s.enginePower * dt;
        if (s.fuel === 0) events.push({ type: 'fuelEmpty' });
      }
      const ground = terrain.groundHeight(s.x);
      if (s.grounded) {
        s.vx = Math.max(0, s.vx - 30 * dt);
        s.vy = 0;
        s.y = ground;
      } else {
        s.vy -= 9.8 * stats.gravity * dt;
        const drag = 0.0006 * stats.drag * s.speed;
        s.vx -= s.vx * drag * dt;
        s.vy -= s.vy * drag * dt;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (!s.grounded && s.y <= terrain.groundHeight(s.x)) {
        s.y = terrain.groundHeight(s.x);
        s.grounded = true;
        events.push({ type: 'touch', x: s.x, y: s.y, speed: s.speed, surface: terrain.surfaceAt(s.x) });
      }
      s.speed = Math.hypot(s.vx, s.vy);
      s.maxY = Math.max(s.maxY, s.y);
      s.maxSpeed = Math.max(s.maxSpeed, s.speed);
      const layer = layerAt(s.y);
      if (layer !== s.layer) {
        events.push({ type: 'layer', from: s.layer, to: layer });
        s.layer = layer;
      }
      if (s.grounded && s.speed < 1) {
        s.ended = true;
        s.endReason = 'stopped';
      }
    },
    addFuel(seconds) {
      s.fuel = Math.min(s.fuelCapacity, s.fuel + seconds);
    },
    push(speed) {
      const v = Math.max(1, s.speed);
      s.vx += (s.vx / v) * speed;
      s.vy += (s.vy / v) * speed;
    },
    end(reason) {
      s.ended = true;
      s.endReason = reason;
    },
    drainEvents() {
      const out = events;
      events = [];
      return out;
    },
  };
}
