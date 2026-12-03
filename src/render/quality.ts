// STAND-IN (package 5 replaces this file). Keeps the contract: createQuality(initial): Quality.
import type { QualityLevel, QualitySetting } from '../core/types';
import type { Quality, QualityParams } from './contracts';

export const QUALITY_LEVELS: Record<QualityLevel, QualityParams> = {
  low: { level: 'low', pixelRatio: 1, bloom: false, shadows: false, particles: 0.4, drawDistance: 900, density: 0.5 },
  medium: { level: 'medium', pixelRatio: 1.5, bloom: true, shadows: false, particles: 0.7, drawDistance: 1400, density: 0.8 },
  high: { level: 'high', pixelRatio: 2, bloom: true, shadows: true, particles: 1, drawDistance: 2000, density: 1 },
};

export function createQuality(initial: QualitySetting): Quality {
  const listeners = new Set<(p: QualityParams) => void>();
  let params = QUALITY_LEVELS[initial === 'auto' ? 'medium' : initial];
  return {
    get params() { return params; },
    setSetting(setting) {
      const next = QUALITY_LEVELS[setting === 'auto' ? 'medium' : setting];
      if (next === params) return;
      params = next;
      listeners.forEach((f) => f(params));
    },
    sample() { /* no automatic detection in the stand-in */ },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
