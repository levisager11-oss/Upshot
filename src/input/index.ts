// STAND-IN (package 4 replaces this file). Keeps the contract: createInput(root): InputSource.
// Keyboard and a bare-bones pointer: hold = boost, upper/lower half = tilt.
import type { InputAction, InputMode, InputSource } from '../core/contracts';
import type { Device, FlightInput } from '../core/types';

export function createInput(root: HTMLElement): InputSource {
  const keys = new Set<string>();
  const taps = new Set<() => void>();
  const actions = new Set<(a: InputAction) => void>();
  const devices = new Set<(d: Device) => void>();
  let mode: InputMode = 'off';
  let device: Device = 'keyboard';
  let pointerDown = false;
  let pointerTilt = 0;
  const setDevice = (d: Device): void => { if (d !== device) { device = d; devices.forEach((f) => f(d)); } };
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    setDevice('keyboard');
    keys.add(e.code);
    if (e.code === 'Space') { e.preventDefault(); if (mode === 'launch') taps.forEach((f) => f()); }
    if (e.code === 'Escape' || e.code === 'KeyP') actions.forEach((f) => f('pause'));
    if (e.code === 'KeyR') actions.forEach((f) => f('retry'));
    if (e.code === 'Enter') actions.forEach((f) => f('confirm'));
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  root.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button, a, input, [data-ui]')) return;
    setDevice(e.pointerType === 'touch' ? 'touch' : 'mouse');
    pointerDown = true;
    pointerTilt = e.clientY < window.innerHeight / 2 ? 1 : -1;
    if (mode === 'launch') taps.forEach((f) => f());
  });
  window.addEventListener('pointerup', () => { pointerDown = false; });
  return {
    get device() { return device; },
    read(): FlightInput {
      if (mode !== 'flight') return { tilt: 0, boost: false, aim: null };
      const up = keys.has('ArrowUp') || keys.has('KeyW') || keys.has('ArrowLeft') || keys.has('KeyA');
      const down = keys.has('ArrowDown') || keys.has('KeyS') || keys.has('ArrowRight') || keys.has('KeyD');
      const tilt = (up ? 1 : 0) - (down ? 1 : 0) + (pointerDown ? pointerTilt : 0);
      return { tilt: Math.max(-1, Math.min(1, tilt)), boost: keys.has('Space') || pointerDown, aim: null };
    },
    setMode(m) { mode = m; },
    onTap(fn) { taps.add(fn); return () => taps.delete(fn); },
    onAction(fn) { actions.add(fn); return () => actions.delete(fn); },
    onDevice(fn) { devices.add(fn); return () => devices.delete(fn); },
    setAimOrigin() { /* not used by the stand-in */ },
    touchInsets: () => ({ left: 0, right: 0, top: 0, bottom: 0 }),
  };
}
