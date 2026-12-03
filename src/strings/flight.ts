/** Texts of the in-flight screens: HUD, launch bars, hints, results and pause. */
import type { Device, EndReason } from '../core/types';

export const HUD = {
  pause: 'Pause',
  speedUnit: 'm/s',
  fuelLow: 'LOW',
  fuelEmpty: 'EMPTY',
  best: 'Best',
  spaceport: 'Spaceport',
  /** Beyond: "Coast in 840 m". */
  nextIn: (region: string, metres: string) => `${region} in ${metres}`,
  engine: (pct: number) => `Engine ${pct}%`,
  ringChain: 'Rings',
};

export const CALLOUT = {
  skip: 'Skip!',
  skipN: (n: number) => `Skip ×${n}`,
  tumble: 'Tumble!',
  chain: (n: number) => `Ring ×${n}`,
  chainEnd: (n: number) => `Chain ×${n}!`,
  firstRegion: 'New place!',
  record: 'New record!',
  achievement: 'Achievement!',
  fuelEmpty: 'Out of fuel: glide!',
  fuelGot: '+Fuel',
};

/** The word for "do the thing" on each device. */
const DO: Record<Device, string> = { touch: 'Tap', mouse: 'Click', keyboard: 'Press Space' };

export const LAUNCH = {
  power: 'Power',
  angle: 'Angle',
  setPower: (d: Device) => `${DO[d]} to set power`,
  setAngle: (d: Device) => `${DO[d]} to set the angle`,
  perfect: 'PERFECT!',
  good: 'Nice!',
  ready: 'Fire!',
};

export const HINTS: Record<string, (d: Device) => string> = {
  power: (d) => `${DO[d]} when the marker is in the gold zone`,
  angle: (d) => `${DO[d]} again to pick the angle`,
  tilt: (d) => (d === 'touch' ? 'Slide your left thumb up or down to tilt' : d === 'mouse' ? 'Point with the mouse to aim the nose' : 'Use ↑ ↓ or W S to tilt the nose'),
  boost: (d) => (d === 'touch' ? 'Hold the right side to boost' : d === 'mouse' ? 'Hold the mouse button to boost' : 'Hold Space to boost'),
  fuel: () => 'Fuel is low: grab the red cans',
  mid: () => 'Middle air: more fuel cans and rings',
  high: () => 'High air is fast, but the engine fades',
  skip: () => 'Come in flat and fast to skip',
};

export const RESULTS = {
  headline: {
    tumbled: ['Tumble time!', 'What a wipeout!', 'Crash-tastic!'],
    stopped: ['Nice slide!', 'Smooth landing!', 'Touchdown!'],
    docked: ['Docked!', 'Made it!', 'Bullseye!'],
  } satisfies Record<EndReason, string[]>,
  newBest: 'NEW BEST',
  beatBy: (metres: string) => `+${metres} on your best`,
  lines: {
    collected: 'Coins grabbed',
    distance: 'Distance',
    perfect: 'Perfect launch',
    best: 'Best bonus',
    region: (name: string) => `First time: ${name}`,
    regions: (n: number) => `${n} new places`,
  },
  total: 'Total',
  toNext: (metres: string, place: string) => `${metres} to the ${place}`,
  toSpaceport: (metres: string) => `${metres} to the Spaceport`,
  beyond: 'Beyond',
  flyAgain: 'Fly again',
  shop: 'Shop',
  menu: 'Menu',
  shopBadge: (n: number) => `${n} upgrade${n === 1 ? '' : 's'} ready`,
  shopHint: 'Spend your coins on upgrades!',
  skipReveal: 'Tap to skip',
};

export const PAUSE = {
  title: 'Paused',
  resume: 'Resume',
  giveUp: 'Give up',
  settings: 'Settings',
  howto: 'How to play',
  menu: 'Menu',
  keys: 'Esc or P to resume',
};
