/**
 * The flight HUD: distance, route strip, height gauge with the three layers, fuel, speed, coins,
 * the ring chain and the pause button, plus short call-outs that fly in for skips, chains,
 * records and the like.
 *
 * Built once. Per frame it only writes text nodes whose value changed and moves markers with
 * transforms; call-outs and flying coins come from small pools, so a flight creates no nodes.
 */
import './hud.css';
import { CEILING, DOCK_X, GATE_X, LAYER_HIGH, LAYER_MID, ORBIT_CEILING, RING_CHAIN_WINDOW, SPACE_Y, STATION_X } from '../../core/constants';
import type { LayerId, RegionSpan } from '../../core/types';
import { ACHIEVEMENTS } from '../../data/achievements';
import { MISSIONS } from '../../data/missions';
import { missionText } from '../../strings/missions';
import { ROCKETS } from '../../data/rockets';
import { REGION_NAMES } from '../../strings/common';
import { CALLOUT, HUD } from '../../strings/flight';
import type { Screen, UiDeps } from '../contracts';
import { button, h, pop, reducedMotion, show } from '../kit/dom';
import { icons } from '../kit/icons';
import { placePic, picture, rocketPic } from '../kit/comic';
import { FLAG_SVG, PORT_SVG, routeSegments, routeShare, splitDistance } from './route';
import { createCallouts } from './callouts';

const SPEED_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M3 8h9M2 12h12M3 16h9"/><path d="M14 6l6 6-6 6" stroke-linejoin="round"/></svg>';
const RING_SVG =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="none" stroke="#0a0e2e" stroke-width="10"/><circle cx="24" cy="24" r="19" fill="#fffdf6" stroke="#fffdf6" stroke-width="5"/><circle class="hud-chain__timer" cx="24" cy="24" r="19" fill="none" stroke="#39b4f3" stroke-width="5.5" pathLength="100" stroke-dasharray="100" transform="rotate(-90 24 24)"/></svg>';
const COIN_SVG = icons.coin;

/** A text node inside an element, so updates change only its data (no new nodes). */
function textIn(el: HTMLElement, initial = ''): Text {
  const t = document.createTextNode(initial);
  el.append(t);
  return t;
}
function setText(t: Text, v: string): void {
  if (t.data !== v) t.data = v;
}

/**
 * Height → 0..1 on the gauge, each layer taking a third. In orbit the three layers share the lower
 * three fifths and space (from the top of the sky up to the top of space) the upper two.
 */
function gaugeShare(y: number, orbit = false): number {
  if (orbit) {
    if (y >= CEILING) return Math.min(1, 0.6 + ((y - CEILING) / (ORBIT_CEILING - CEILING)) * 0.4);
    return gaugeShare(y) * 0.6;
  }
  if (y <= 0) return 0;
  if (y < LAYER_MID) return (y / LAYER_MID) / 3;
  if (y < LAYER_HIGH) return 1 / 3 + ((y - LAYER_MID) / (LAYER_HIGH - LAYER_MID)) / 3;
  return Math.min(1, 2 / 3 + ((y - LAYER_HIGH) / (CEILING - LAYER_HIGH)) / 3);
}

const FLY_POOL = 10;

export function createHud(deps: UiDeps): Screen {
  const { bus, game, store, input } = deps;

  /* ── Route strip ── */
  const strip = routeSegments('hud-route');
  const best = h('div', { class: 'hud-route__mover hud-route__mover--best' }, h('i', { class: 'hud-route__flag', html: FLAG_SVG }));
  const mePic = picture('', 'hud-route__me');
  const me = h('div', { class: 'hud-route__mover' }, mePic);
  const port = h('i', { class: 'hud-route__port', html: PORT_SVG });
  const beyondLabel = h('span', { class: 'hud-route__beyond' });
  const beyondText = textIn(beyondLabel);
  const beyondSeg = h('i', { class: 'hud-route__seg hud-route__seg--beyond' });
  const shade = h('i', { class: 'hud-route__shade' });
  const route = h('div', { class: 'hud-route' }, strip.el, shade, beyondSeg, beyondLabel, best, me, port);

  /* ── Distance, fuel, coins, speed ── */
  const distNum = h('span', { class: 'hud-dist__num' });
  const distNumT = textIn(distNum, '0');
  const distUnit = h('span', { class: 'hud-dist__unit' });
  const distUnitT = textIn(distUnit, 'm');
  const dist = h('div', { class: 'hud-dist u-pow' }, distNum, distUnit);

  const fuelFill = h('i', { class: 'hud-fuel__fill' });
  const fuelTag = h('b', { class: 'hud-fuel__tag' });
  const fuelTagT = textIn(fuelTag);
  const fuel = h('div', { class: 'hud-fuel' }, h('span', { class: 'hud-fuel__icon', html: icons.fuel }), h('div', { class: 'hud-fuel__meter' }, fuelFill, fuelTag));

  const coinNum = h('span', { class: 'hud-chip__num' });
  const coinT = textIn(coinNum, '0');
  const coinIcon = h('span', { class: 'hud-chip__icon', html: COIN_SVG });
  const coins = h('div', { class: 'hud-chip hud-chip--coin' }, coinIcon, coinNum);

  const speedNum = h('span', { class: 'hud-chip__num' });
  const speedT = textIn(speedNum, '0');
  const speed = h('div', { class: 'hud-chip hud-chip--speed' }, h('span', { class: 'hud-chip__icon', html: SPEED_SVG }), speedNum, h('small', null, HUD.speedUnit));


  /* ── Ring chain ── */
  const chainNum = h('b', { class: 'hud-chain__num u-pow u-pow--sky' });
  const chainT = textIn(chainNum, '×0');
  const chain = h('div', { class: 'hud-chain' }, h('span', { class: 'hud-chain__ring', html: RING_SVG }), chainNum);
  const chainTimer = chain.querySelector('.hud-chain__timer') as SVGCircleElement;
  const left = h('div', { class: 'hud-left' }, dist, fuel, h('div', { class: 'hud-row' }, coins, speed), chain);

  /* ── Height gauge ── */
  const bands = (['high', 'mid', 'low'] as LayerId[]).map((id) => h('i', { class: `hud-alt__band hud-alt__band--${id}` }));
  const engineFade = h('i', { class: 'hud-alt__engine' });
  bands[0]!.append(engineFade);
  // 2.0: on a flight through the Sky Gate the gauge grows a space band on top, with the edge of space marked.
  const spaceBand = h('i', { class: 'hud-alt__band hud-alt__band--space' }, h('i', { class: 'hud-alt__edge', style: `bottom:${(((SPACE_Y - CEILING) / (ORBIT_CEILING - CEILING)) * 100).toFixed(1)}%` }));
  bands.unshift(spaceBand);
  const altLabel = h('span', { class: 'hud-alt__label' });
  const altT = textIn(altLabel, '0 m');
  const flame = h('span', { class: 'hud-alt__flame', html: icons.flame });
  const altPic = picture('', 'hud-alt__pic');
  const altMarker = h('div', { class: 'hud-alt__marker' }, altLabel, h('i', { class: 'hud-alt__dot' }, altPic), flame);
  const altMover = h('div', { class: 'hud-alt__mover' }, altMarker);
  const alt = h('div', { class: 'hud-alt' }, h('div', { class: 'hud-alt__bands' }, ...bands), altMover);

  /* ── Call-outs and flying coins ── */
  const callouts = createCallouts();
  const flyLayer = h('div', { class: 'hud-fly' });
  const flyers: { el: HTMLElement; anim: Animation | null }[] = [];
  for (let i = 0; i < FLY_POOL; i++) {
    const el = h('i', { class: 'hud-fly__coin', html: COIN_SVG });
    flyLayer.append(el);
    flyers.push({ el, anim: null });
  }
  let flyNext = 0;

  const root = h('div', { class: 'hud u-hidden' }, route, left, alt, callouts.el, flyLayer);
  const pauseBtn = button(bus, '', () => game.pause(), { class: 'u-btn--icon hud-pause', icon: icons.pause, label: HUD.pause });
  const pauseWrap = h('div', { class: 'hud-pause-wrap u-hidden' }, pauseBtn);
  deps.root.append(root, pauseWrap);

  /* ── State ── */
  let active = false;
  let lastDist = -1;
  let lastSpeed = -1;
  let lastAlt = -1;
  let lastRoute = -1;
  let lastAltShare = -1;
  let lastFuel = -1;
  let lastFlame = -1;
  let lastChainShare = -1;
  let lastChain = -1;
  let fuelState: '' | 'low' | 'empty' = '';
  let beyond = false;
  let beyondKey = '';
  let lastBeyondLeft = -1;
  let layer: LayerId = 'low';
  let orbitGauge = false;
  /** This flight: said the gate hint, the station hint, the space call-out. */
  let gateSaid = false;
  let stationSaid = false;
  let coinRect: { x: number; y: number } | null = null;
  let boosting = false;

  const setLayer = (id: LayerId): void => {
    layer = id;
    alt.dataset.layer = id;
  };

  const setBeyond = (on: boolean): void => {
    beyond = on;
    route.classList.toggle('is-beyond', on);
    root.classList.toggle('is-beyond', on);
    beyondKey = '';
    lastRoute = -1;
  };

  const placeBest = (): void => {
    const b = store.get().best;
    best.style.transform = `translateX(${(routeShare(b) * 100).toFixed(2)}%)`;
    best.classList.toggle('u-hidden', b <= 0 || b >= DOCK_X);
  };

  const reset = (): void => {
    lastDist = lastSpeed = lastAlt = lastRoute = lastAltShare = lastFuel = lastFlame = lastChainShare = lastChain = -1;
    lastBeyondLeft = -1;
    mePic.src = altPic.src = rocketPic(store.get().body);
    fuelState = '';
    fuel.classList.remove('is-low', 'is-empty', 'is-boost');
    setText(fuelTagT, '');
    setText(coinT, '0');
    chain.classList.remove('is-on');
    setBeyond(false);
    setLayer('low');
    orbitGauge = false;
    alt.classList.remove('is-orbit');
    gateSaid = stationSaid = false;
    placeBest();
    for (const s of strip.segments) s.classList.remove('is-here');
    coinRect = null;
    boosting = false;
  };

  const applyInsets = (): void => {
    // The HUD keeps to the top edge; the height gauge sits on the right above the touch controls.
    const ti = input.touchInsets();
    const touch = input.device === 'touch';
    const vh = window.innerHeight;
    const reserve = Math.max(ti.bottom, touch ? Math.min(vh * 0.32, 220) : vh * 0.14);
    root.style.setProperty('--hud-reserve-b', `${Math.round(reserve)}px`);
    root.style.setProperty('--hud-reserve-r', `${Math.round(ti.right > 0 && ti.bottom === 0 ? ti.right : 0)}px`);
    requestAnimationFrame(() => {
      if (!active) return;
      const r = left.getBoundingClientRect();
      game.setInsets({ top: Math.round(r.bottom) });
    });
  };

  bus.on('phase', ({ from, to }) => {
    const flying = to === 'flight';
    show(pauseWrap, to === 'flight' || to === 'launch');
    if (flying && !active) {
      reset();
      active = true;
      show(root, true);
      pop(root, 'hud-in');
      applyInsets();
    } else if (!flying && active) {
      active = false;
      show(root, false);
      callouts.clear();
      if (from === 'flight') game.setInsets({ top: 0 });
    }
  });
  window.addEventListener('resize', () => {
    coinRect = null;
    if (active) applyInsets();
  });

  /* ── Events ── */
  const throwCoin = (wx: number, wy: number): void => {
    if (reducedMotion()) return;
    const p = game.project(wx, wy);
    if (!p) return;
    if (!coinRect) {
      const r = coinIcon.getBoundingClientRect();
      coinRect = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    const f = flyers[flyNext]!;
    flyNext = (flyNext + 1) % FLY_POOL;
    f.anim?.cancel();
    const midX = (p.x + coinRect.x) / 2 + 30;
    const midY = Math.min(p.y, coinRect.y) - 40;
    f.anim = f.el.animate(
      [
        { transform: `translate(${p.x - 11}px, ${p.y - 11}px) scale(0.6)`, opacity: 1 },
        { transform: `translate(${midX - 11}px, ${midY - 11}px) scale(1.25) rotate(160deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${coinRect.x - 11}px, ${coinRect.y - 11}px) scale(0.7) rotate(340deg)`, opacity: 0.9 },
      ],
      { duration: 560, easing: 'cubic-bezier(.3,.7,.4,1)' },
    );
  };

  /** Flight time at which 'top of the sky' was said (-1 = not yet in this flight). */
  let topSaidAt = -1;
  bus.on('pickup', (e) => {
    if (!active) return;
    if (e.coins > 0) {
      setText(coinT, String(game.flightCoins()));
      pop(coins, 'hud-bump');
      throwCoin(e.x, e.y);
    }
    if (e.kind === 'fuel') {
      pop(fuel, 'hud-bump');
      callouts.show(CALLOUT.fuelGot, '', 'fuel', true);
    }
    if (e.kind === 'ring' && e.chain >= 2) callouts.show(CALLOUT.chain(e.chain), '', 'sky', e.chain < 4);
    if (e.kind === 'ring') pop(chain, 'hud-bump');
  });
  bus.on('chain:end', ({ length }) => {
    if (active && length >= 3) callouts.show(CALLOUT.chainEnd(length), '', 'gold', false);
  });
  bus.on('skip', ({ count }) => {
    if (!active) return;
    callouts.show(count > 1 ? CALLOUT.skipN(count) : CALLOUT.skip, '', 'sky', false);
    // A rocket that gets fuel back from a skip: the fuel bar jumps and says so.
    if ((ROCKETS[store.get().body]?.skipFuel ?? 0) > 0) {
      pop(fuel, 'hud-bump');
      callouts.show(CALLOUT.fuelGot, '', 'fuel', true);
    }
  });
  bus.on('tumble', () => {
    if (active) callouts.show(CALLOUT.tumble, '', 'hot', false);
  });
  bus.on('record', () => {
    if (!active) return;
    callouts.show(CALLOUT.record, '', 'gold', false);
    pop(best, 'hud-flag-pass');
  });
  bus.on('achievement', ({ id }) => {
    if (!active) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    // Toki shows its own big "unlocked" message, so this is only a little badge.
    callouts.show(def ? `${def.icon} ${def.name}` : `★ ${CALLOUT.achievement}`, '', 'badge', true);
  });
  bus.on('fuel:empty', () => {
    if (!active) return;
    callouts.show(CALLOUT.fuelEmpty, '', 'hot', false);
    pop(fuel, 'u-shake');
  });
  bus.on('region', ({ span }: { span: RegionSpan }) => {
    if (!active) return;
    if (span.lap === 0) {
      strip.segments.forEach((s, i) => s.classList.toggle('is-here', i === span.index));
      const seg = strip.segments[span.index];
      if (seg) pop(seg, 'hud-seg-flash');
    }
  });
  bus.on('layer', ({ to }) => {
    if (active) setLayer(to);
  });
  bus.on('boost', ({ on }) => {
    boosting = on;
    fuel.classList.toggle('is-boost', on);
  });
  /* ── 2.0 ── */
  bus.on('gate', () => {
    if (!active) return;
    callouts.show(CALLOUT.gate, '', 'sky', false);
    orbitGauge = true;
    alt.classList.add('is-orbit');
    lastAltShare = -1;
  });
  bus.on('space', ({ on }) => {
    if (!active) return;
    if (on) callouts.show(CALLOUT.space, '', 'sky', false);
    else {
      const s = game.flight();
      if (s && s.speed > 120 && s.vy < -30) callouts.show(CALLOUT.reentry, '', 'hot', false);
    }
  });
  bus.on('rock', ({ shield }) => {
    if (active) callouts.show(shield ? CALLOUT.shield : CALLOUT.rock, '', shield ? 'sky' : 'hot', true);
  });
  bus.on('satellite', ({ n }) => {
    if (!active) return;
    callouts.show(CALLOUT.satellite(n), '', 'gold', true);
    setText(coinT, String(game.flightCoins()));
    pop(coins, 'hud-bump');
  });
  bus.on('station', ({ first }) => {
    if (active && !first) callouts.show(CALLOUT.station, '', 'fuel', false);
  });
  bus.on('chute', () => {
    if (active) callouts.show(CALLOUT.chute, '', 'sky', false);
  });
  bus.on('part:drop', ({ part }) => {
    if (active && part === 'sparetank') callouts.show(CALLOUT.spareDrop, '', 'fuel', true);
  });
  bus.on('mission', ({ id }) => {
    if (!active) return;
    const m = MISSIONS.find((x) => x.id === id);
    if (m) callouts.show(`✓ ${missionText(m)}`, CALLOUT.mission, 'badge', true);
  });

  /* ── Per frame ── */
  return {
    update(dt) {
      callouts.update(dt);
      if (!active) return;
      const s = game.flight();
      if (!s) return;

      // The top of the sky pushes back: say so the first time in a flight (not on a flight into space).
      if (s.t < topSaidAt) topSaidAt = -1;
      if (topSaidAt < 0 && s.y > CEILING + 12 && !s.orbit) {
        topSaidAt = s.t;
        callouts.show(CALLOUT.ceiling, '', 'sky', false);
      }

      // Distance: number and unit as separate text nodes.
      const d = Math.floor(Math.max(0, s.x));
      if (d !== lastDist) {
        lastDist = d;
        const [n, u] = splitDistance(d);
        setText(distNumT, n);
        setText(distUnitT, u);
      }

      // Speed.
      const v = Math.round(s.speed);
      if (v !== lastSpeed) {
        lastSpeed = v;
        setText(speedT, String(v));
      }

      // 2.0: point at the Sky Gate on the way in, and at the station in space.
      if (!gateSaid && !s.orbit && store.get().docked && s.x > GATE_X - 700 && s.x < GATE_X - 150) {
        gateSaid = true;
        callouts.show(CALLOUT.gateAim, '', 'sky', false);
      }
      if (!stationSaid && s.inSpace && s.x > STATION_X - 1500 && s.x < STATION_X - 200) {
        stationSaid = true;
        callouts.show(CALLOUT.stationNear, '', 'gold', false);
      }

      // Route strip (or, in Beyond, the stretch of the current region).
      if (s.x > DOCK_X !== beyond) setBeyond(s.x > DOCK_X);
      if (!beyond) {
        const share = Math.round(routeShare(s.x) * 1000);
        if (share !== lastRoute) {
          lastRoute = share;
          me.style.transform = `translateX(${share / 10}%)`;
          shade.style.transform = `scaleX(${1 - share / 1000})`;
        }
      } else {
        const span = game.world.regionAt(s.x);
        const key = `${span.lap}:${span.index}`;
        if (key !== beyondKey) {
          beyondKey = key;
          beyondSeg.style.backgroundImage = `url(${placePic(span.id)})`;
          lastBeyondLeft = -1;
        }
        const share = Math.round(((s.x - span.start) / Math.max(1, span.end - span.start)) * 1000);
        if (share !== lastRoute) {
          lastRoute = share;
          me.style.transform = `translateX(${Math.min(1000, Math.max(0, share)) / 10}%)`;
          shade.style.transform = 'scaleX(0)';
        }
        // High in orbit the label is about the station instead of the land far below.
        const aloft = s.orbit && s.y > CEILING;
        const toStation = aloft && s.x < STATION_X;
        const leftM = toStation ? Math.max(0, Math.ceil((STATION_X - s.x) / 100) * 100) : aloft ? -2 : Math.max(0, Math.ceil((span.end - s.x) / 10) * 10);
        if (leftM !== lastBeyondLeft) {
          lastBeyondLeft = leftM;
          const next = game.world.regionAt(span.end + 1);
          const [n, u] = splitDistance(Math.max(0, leftM));
          setText(beyondText, toStation ? HUD.stationIn(`${n} ${u}`) : aloft ? HUD.deepOrbit : HUD.nextIn(REGION_NAMES[next.id], `${n} ${u}`));
        }
      }

      // Height gauge.
      if (s.layer !== layer) setLayer(s.layer);
      if (s.orbit && !orbitGauge) {
        orbitGauge = true;
        alt.classList.add('is-orbit');
      }
      alt.classList.toggle('is-space', s.orbit && s.y > CEILING);
      const a = Math.round(gaugeShare(s.y, s.orbit) * 500);
      if (a !== lastAltShare) {
        lastAltShare = a;
        altMover.style.transform = `translateY(${-a / 5}%)`;
      }
      const altM = Math.max(0, Math.round(s.y / 5) * 5);
      if (altM !== lastAlt) {
        lastAlt = altM;
        setText(altT, `${altM} m`);
      }
      const fl = Math.round(s.enginePower * 20);
      if (fl !== lastFlame) {
        lastFlame = fl;
        flame.style.opacity = String(0.15 + (fl / 20) * 0.85);
        flame.style.transform = `scale(${(0.55 + (fl / 20) * 0.45).toFixed(2)})`;
        alt.classList.toggle('is-fading', fl < 19 && layer === 'high');
      }

      // Fuel.
      const cap = s.fuelCapacity > 0 ? s.fuelCapacity : 1;
      const f = Math.round((s.fuel / cap) * 200);
      if (f !== lastFuel) {
        lastFuel = f;
        fuelFill.style.clipPath = `inset(0 ${100 - f / 2}% 0 0)`;
        const st: typeof fuelState = s.fuel <= 0 ? 'empty' : f < 50 ? 'low' : '';
        if (st !== fuelState) {
          fuelState = st;
          fuel.classList.toggle('is-low', st === 'low');
          fuel.classList.toggle('is-empty', st === 'empty');
          setText(fuelTagT, st === 'low' ? HUD.fuelLow : st === 'empty' ? HUD.fuelEmpty : '');
        }
      }
      if (boosting !== s.boosting) {
        boosting = s.boosting;
        fuel.classList.toggle('is-boost', boosting);
      }

      // Ring chain.
      const field = game.pickups();
      const c = field ? field.chain : 0;
      if (c !== lastChain) {
        const was = lastChain;
        lastChain = c;
        chain.classList.toggle('is-on', c > 0);
        if (c > 0) setText(chainT, `×${c}`);
        if (c > was && was >= 0 && c > 0) pop(chainNum, 'hud-bump');
      }
      if (c > 0 && field) {
        const share = Math.round(Math.max(0, Math.min(1, field.chainTime / RING_CHAIN_WINDOW)) * 100);
        if (share !== lastChainShare) {
          lastChainShare = share;
          chainTimer.style.strokeDashoffset = String(100 - share);
          chain.classList.toggle('is-hurry', share < 34);
        }
      }
    },
  };
}
