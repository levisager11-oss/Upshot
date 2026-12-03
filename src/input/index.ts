/**
 * Keyboard, mouse and touch → what the game needs (contract: createInput(root): InputSource).
 *
 * - 'launch': a tap or click anywhere that is not a button, Space or Enter calls the tap handlers.
 * - 'flight': keys tilt (with a short ramp) and boost; the mouse aims the nose at the pointer once
 *   it moves and boosts while held; touch has a tilt pad on the left half and boost on the right.
 * - 'menu' and 'off': nothing reaches the game, buttons work as usual (actions still fire in menu).
 */
import type { InputAction, InputMode, InputSource } from '../core/contracts';
import type { Device, FlightInput, Insets } from '../core/types';
import {
  KEYS_BOOST,
  KEYS_DOWN,
  KEYS_UP,
  TOUCH_TOP,
  aimAngle,
  dragAnchor,
  keyIntent,
  pointerDevice,
  rampTilt,
  thumbTilt,
  touchZone,
} from './logic';
import { createTouchControls } from './touch';

/** Things the screens own: their taps and keys are never taken. */
const UI_SELECTOR = 'button, a, input, select, textarea, label, [contenteditable], [data-ui], .u-dim';
const TYPING_SELECTOR = 'input, textarea, select, [contenteditable]';
const GAME_KEYS = new Set([...KEYS_UP, ...KEYS_DOWN, ...KEYS_BOOST]);

const ZERO: Insets = { left: 0, right: 0, top: 0, bottom: 0 };

function isUi(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest(UI_SELECTOR);
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest(TYPING_SELECTOR);
}

/** Whether a button or link has focus (then Space and Enter belong to it in menus). */
function focusOnControl(): boolean {
  const el = document.activeElement;
  return !!el && el !== document.body && el.matches('button, a[href], input, select, textarea, [role="button"]');
}

let probe: HTMLElement | null = null;
function topLimit(): number {
  // The HUD's top strip, plus the notch on phones that have one.
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px)';
    document.body.append(probe);
  }
  return TOUCH_TOP + (parseFloat(getComputedStyle(probe).paddingTop) || 0);
}

interface Thumb {
  zone: 'tilt' | 'boost';
  anchor: number;
  y: number;
}

export function createInput(root: HTMLElement): InputSource {
  const taps = new Set<() => void>();
  const actions = new Set<(a: InputAction) => void>();
  const devices = new Set<(d: Device) => void>();
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  let device: Device = coarse ? 'touch' : 'keyboard';
  let mode: InputMode = 'off';
  let aimOrigin: () => { x: number; y: number } | null = () => null;

  // Keyboard.
  const keys = new Set<string>();
  let keyTilt = 0;
  let lastRead = 0;

  // Mouse.
  let mouseX = 0;
  let mouseY = 0;
  let mouseKnown = false;
  let mouseBoost = false;
  let mouseId = -1;
  let aiming = false;
  let lastAim: number | null = null;
  let lastTouch = -Infinity;

  // Touch: one record per finger.
  const thumbs = new Map<number, Thumb>();
  let tiltId = -1;
  let topCache = TOUCH_TOP;

  const out: FlightInput = { tilt: 0, boost: false, aim: null };
  const controls = createTouchControls(root);

  const playing = (): boolean => mode === 'launch' || mode === 'flight';

  const setDevice = (d: Device): void => {
    if (d === device) return;
    device = d;
    refreshControls();
    devices.forEach((f) => f(d));
  };

  const refreshControls = (): void => {
    controls.show(mode === 'flight' && device === 'touch');
  };

  const tap = (): void => {
    taps.forEach((f) => f());
  };
  const act = (a: InputAction): void => {
    actions.forEach((f) => f(a));
  };

  const touchTilt = (): number => {
    const t = thumbs.get(tiltId);
    return t ? thumbTilt(t.anchor - t.y) : 0;
  };
  const touchBoost = (): boolean => {
    for (const t of thumbs.values()) if (t.zone === 'boost') return true;
    return false;
  };
  const drawTouch = (): void => {
    controls.tilt(touchTilt(), thumbs.has(tiltId));
    controls.boost(touchBoost());
  };

  /** Lets go of everything held: keys, mouse button and fingers. */
  const releaseAll = (): void => {
    keys.clear();
    keyTilt = 0;
    mouseBoost = false;
    mouseId = -1;
    thumbs.clear();
    tiltId = -1;
    drawTouch();
  };

  const releasePointer = (id: number): void => {
    if (id === mouseId) {
      mouseId = -1;
      mouseBoost = false;
    }
    if (thumbs.delete(id)) {
      if (id === tiltId) tiltId = -1;
      drawTouch();
    }
  };

  /* ───────────── Keyboard ───────────── */

  window.addEventListener('keydown', (e) => {
    if (mode === 'off' || isTyping(e.target)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return; // browser shortcuts (Ctrl+R) stay the browser's
    const code = e.code;
    const onControl = focusOnControl();
    if (GAME_KEYS.has(code)) {
      // Space on a focused menu button presses that button.
      if (!(mode === 'menu' && onControl && code === 'Space')) e.preventDefault();
      setDevice('keyboard');
      if (!keys.has(code) && (KEYS_UP.includes(code) || KEYS_DOWN.includes(code))) aiming = false;
      keys.add(code);
    }
    if (e.repeat) return;
    if (mode === 'launch' && (code === 'Space' || code === 'Enter' || code === 'NumpadEnter')) {
      e.preventDefault();
      setDevice('keyboard');
      tap();
      return;
    }
    let action: InputAction | null = null;
    if (code === 'Escape' || code === 'KeyP') action = 'pause';
    else if (code === 'KeyR') action = 'retry';
    else if ((code === 'Enter' || code === 'NumpadEnter') && !onControl) action = 'confirm';
    else if (code === 'Backspace') action = 'back';
    if (action) {
      if (code !== 'Escape') e.preventDefault();
      setDevice('keyboard');
      act(action);
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    // Shift released after the other key may report a different code; clear both sides.
    if (e.key === 'Shift') {
      keys.delete('ShiftLeft');
      keys.delete('ShiftRight');
    }
  });

  /* ───────────── Pointer: mouse and touch ───────────── */

  root.addEventListener('pointerdown', (e) => {
    const kind = pointerDevice(e.pointerType, performance.now(), lastTouch);
    if (kind === 'touch') lastTouch = performance.now();
    if (!kind || mode === 'off' || mode === 'menu') {
      if (kind) setDevice(kind);
      return;
    }
    if (isUi(e.target)) {
      setDevice(kind);
      return;
    }
    if (kind === 'mouse' && e.button !== 0) return;
    setDevice(kind);
    if (kind === 'touch') e.preventDefault(); // no imitation mouse events, no selection
    capture(e);

    if (mode === 'launch') {
      tap();
      return;
    }
    // Flight.
    if (kind === 'mouse') {
      mouseId = e.pointerId;
      mouseBoost = true;
      moveMouse(e.clientX, e.clientY, true);
      return;
    }
    if (thumbs.size === 0) topCache = topLimit();
    const zone = touchZone(e.clientX, e.clientY, window.innerWidth, topCache);
    if (!zone) return;
    aiming = false;
    thumbs.set(e.pointerId, { zone, anchor: e.clientY, y: e.clientY });
    if (zone === 'tilt') {
      // The newest thumb on the pad takes over; an older one there no longer steers.
      if (tiltId !== -1 && tiltId !== e.pointerId) thumbs.delete(tiltId);
      tiltId = e.pointerId;
    }
    drawTouch();
  });

  const capture = (e: PointerEvent): void => {
    const el = e.target;
    if (el instanceof Element) {
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* the pointer is already gone */
      }
    }
  };

  const moveMouse = (x: number, y: number, pressed: boolean): void => {
    const moved = !mouseKnown || Math.abs(x - mouseX) + Math.abs(y - mouseY) >= 2;
    mouseX = x;
    mouseY = y;
    mouseKnown = true;
    if (!moved && !pressed) return;
    setDevice('mouse');
    if (mode === 'flight') aiming = true;
  };

  window.addEventListener('pointermove', (e) => {
    const kind = pointerDevice(e.pointerType, performance.now(), lastTouch);
    if (kind === 'mouse') {
      const first = !mouseKnown;
      if (first) {
        // The first move only tells where the pointer is.
        mouseX = e.clientX;
        mouseY = e.clientY;
        mouseKnown = true;
        return;
      }
      moveMouse(e.clientX, e.clientY, false);
      return;
    }
    if (kind !== 'touch') return;
    lastTouch = performance.now();
    const t = thumbs.get(e.pointerId);
    if (!t) return;
    t.y = e.clientY;
    if (t.zone === 'tilt') {
      t.anchor = dragAnchor(t.anchor, t.y);
      drawTouch();
    }
  }, { passive: true });

  const up = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') lastTouch = performance.now();
    releasePointer(e.pointerId);
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  root.addEventListener('lostpointercapture', (e) => releasePointer(e.pointerId));

  /* ───────────── Things that must never happen while playing ───────────── */

  const blockWhilePlaying = (e: Event): void => {
    if (playing() && !isUi(e.target)) e.preventDefault();
  };
  root.addEventListener('contextmenu', blockWhilePlaying);
  root.addEventListener('selectstart', blockWhilePlaying);
  root.addEventListener('dblclick', blockWhilePlaying);
  // Safari's own pinch gesture events.
  root.addEventListener('gesturestart', (e) => { if (playing()) e.preventDefault(); });
  // Two-finger touches must never zoom while flying (iOS ignores user-scalable=no).
  root.addEventListener('touchmove', (e) => { if (playing() && e.cancelable) e.preventDefault(); }, { passive: false });

  // Nothing stays held when the game is left alone.
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
  window.addEventListener('orientationchange', releaseAll);
  screen.orientation?.addEventListener?.('change', releaseAll);
  window.addEventListener('pagehide', releaseAll);

  /* ───────────── The contract ───────────── */

  return {
    get device() { return device; },

    read(): FlightInput {
      const now = performance.now();
      const dt = lastRead ? Math.min(0.1, (now - lastRead) / 1000) : 0;
      lastRead = now;
      const intent = keyIntent(keys);
      keyTilt = rampTilt(keyTilt, intent.tilt, dt);
      if (mode !== 'flight') {
        out.tilt = 0;
        out.boost = false;
        out.aim = null;
        return out;
      }
      out.tilt = Math.max(-1, Math.min(1, keyTilt + touchTilt()));
      out.boost = intent.boost || mouseBoost || touchBoost();
      out.aim = null;
      if (aiming && mouseKnown) {
        const o = aimOrigin();
        if (o) {
          const a = aimAngle(o.x, o.y, mouseX, mouseY);
          if (a !== null) lastAim = a;
          out.aim = lastAim;
        }
      }
      return out;
    },

    setMode(m) {
      if (m === mode) return;
      const was = mode;
      mode = m;
      if (m === 'flight' && was !== 'flight') {
        // A new flight starts with the nose under the player's control, not the old aim.
        aiming = false;
        lastAim = null;
      }
      if (m !== 'flight') {
        // Fingers and the mouse button from the launch or the flight are not carried over.
        mouseBoost = false;
        mouseId = -1;
        thumbs.clear();
        tiltId = -1;
        drawTouch();
      }
      if (playing()) document.documentElement.setAttribute('data-play', '');
      else document.documentElement.removeAttribute('data-play');
      refreshControls();
    },

    onTap(fn) { taps.add(fn); return () => { taps.delete(fn); }; },
    onAction(fn) { actions.add(fn); return () => { actions.delete(fn); }; },
    onDevice(fn) { devices.add(fn); return () => { devices.delete(fn); }; },
    setAimOrigin(fn) { aimOrigin = fn; },
    touchInsets: () => (mode === 'flight' && device === 'touch' ? controls.insets() : ZERO),
  };
}
