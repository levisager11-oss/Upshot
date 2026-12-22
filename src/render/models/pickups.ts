/**
 * Pickups, all instanced: gold coins that spin and twinkle, big ruby medals, fuel cans that dangle
 * from two balloons, and striped boost rings with air rushing through them. Every pickup sits on
 * turning rays of light, as things worth having do in a comic, so it reads against bright and dark
 * skies alike. Draw calls: coins, big coins, fuel cans, rings, rush, rays, glints (7). Nothing is
 * allocated per frame.
 */
import * as THREE from 'three';
import { DOCK_X } from '../../core/constants';
import type { LivePickup } from '../../core/types';
import type { PickupView, RenderCore } from '../contracts';
import { ACCENT, HERO_SELF, addLight, glow, toon } from '../style';
import { BIG_SCALE, bigCoinGeometry, coinGeometry, fuelGeometry, glintGeometry, quad, ringGeometry, rushGeometry } from './pickups/shapes';

/** An instanced mesh that grows when more pickups arrive than it has room for. */
class Pool {
  mesh: THREE.InstancedMesh;
  private cap: number;
  constructor(
    private readonly parent: THREE.Object3D,
    private readonly geo: THREE.BufferGeometry,
    private readonly mat: THREE.Material,
    private readonly colored: boolean,
    cap = 32,
    private readonly order = 0,
  ) {
    this.cap = cap;
    this.mesh = this.make(cap);
  }
  private make(cap: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(this.geo, this.mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (this.colored) {
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    m.frustumCulled = false;
    m.renderOrder = this.order;
    m.count = 0;
    this.parent.add(m);
    return m;
  }
  /** Makes sure there is room for n instances (doubles the capacity when needed). */
  ensure(n: number): void {
    if (n <= this.cap) return;
    let cap = this.cap;
    while (cap < n) cap *= 2;
    this.parent.remove(this.mesh);
    this.mesh.dispose();
    this.cap = cap;
    this.mesh = this.make(cap);
  }
  finish(count: number): void {
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.dispose();
  }
}

/** Rays of light round a soft middle, fading outwards. */
function rayTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.translate(size / 2, size / 2);
  g.fillStyle = '#fff';
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const w = i % 2 ? 0.13 : 0.19;
    const r = (size / 2) * (i % 2 ? 0.82 : 1);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a - w) * r, Math.sin(a - w) * r);
    g.lineTo(Math.cos(a + w) * r, Math.sin(a + w) * r);
    g.fill();
  }
  // Fade the rays towards their ends, then a disc behind the pickup itself.
  g.globalCompositeOperation = 'destination-in';
  const fade = g.createRadialGradient(0, 0, 0, 0, 0, size / 2);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.42, 'rgba(255,255,255,0.75)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(-size / 2, -size / 2, size, size);
  g.globalCompositeOperation = 'source-over';
  const core = g.createRadialGradient(0, 0, 0, 0, 0, size * 0.32);
  core.addColorStop(0, 'rgba(255,255,255,0.9)');
  core.addColorStop(0.6, 'rgba(255,255,255,0.35)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core;
  g.fillRect(-size / 2, -size / 2, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Laid over the picture as paint, but leaving alone how strongly ink lines may show there (see addLight). */
function wash(mat: THREE.MeshBasicMaterial): THREE.MeshBasicMaterial {
  addLight(mat);
  mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  return mat;
}

export function createPickupView(core: RenderCore): PickupView {
  const root = new THREE.Group();
  root.name = 'pickups';
  // A little warm light of their own so coins and cans stay bright under blue night light.
  const coinMat = toon({ self: HERO_SELF, noFog: true, rim: 1.2, emissive: 0x9a6400, emissiveStrength: 1.8 });
  const fuelMat = toon({ self: HERO_SELF, noFog: true, rim: 1.2, emissive: 0x4a2414, emissiveStrength: 1.2 });
  const ringMat = glow(0xffffff, 1.25, { vertexColors: true });
  const rays = rayTexture();
  const haloMat = wash(new THREE.MeshBasicMaterial({ map: rays, transparent: true, opacity: 0.72, depthWrite: false, fog: false, toneMapped: false }));
  const rushMat = wash(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }));
  const glintMat = glow(ACCENT.coinLight, 2.2, { additive: true });

  const geos = { coin: coinGeometry(), big: bigCoinGeometry(), fuel: fuelGeometry(), ring: ringGeometry(), rush: rushGeometry(), halo: quad(1), glint: glintGeometry() };
  // The rays go first so the pickups draw over them.
  const halos = new Pool(root, geos.halo, haloMat, true, 64, 4);
  const coins = new Pool(root, geos.coin, coinMat, false, 64);
  const bigs = new Pool(root, geos.big, coinMat, false, 16);
  const fuels = new Pool(root, geos.fuel, fuelMat, false, 16);
  const rings = new Pool(root, geos.ring, ringMat, true, 16);
  const rushes = new Pool(root, geos.rush, rushMat, false, 16, 5);
  const glints = new Pool(root, geos.glint, glintMat, false, 32, 6);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const col = new THREE.Color();
  const haloCoin = new THREE.Color(0xffd34a);
  const haloBig = new THREE.Color(0xffe27a);
  const haloFuel = new THREE.Color(0xffb08a);

  return {
    root,
    sync(list: readonly LivePickup[], frame) {
      const t = frame.time;
      let nc = 0;
      let nb = 0;
      let nf = 0;
      let nr = 0;
      let nh = 0;
      let ng = 0;
      // Count first so pools can grow once, before writing.
      for (const it of list) {
        if (it.taken) continue;
        if (it.kind === 'coin') {
          if (it.value > 1) nb++;
          else nc++;
        } else if (it.kind === 'fuel') nf++;
        else nr++;
      }
      coins.ensure(nc);
      bigs.ensure(nb);
      fuels.ensure(nf);
      rings.ensure(nr);
      halos.ensure(nc + nb + nf);
      rushes.ensure(nr);
      glints.ensure(nb + nc);
      nc = nb = nf = nr = 0;
      const camQ = core.camera.quaternion;

      const addHalo = (x: number, y: number, size: number, c: THREE.Color, turn: number): void => {
        p.set(x, y, -2);
        s.set(size, size, 1);
        q2.setFromAxisAngle(zAxis, turn);
        halos.mesh.setMatrixAt(nh, m4.compose(p, q.copy(camQ).multiply(q2), s));
        halos.mesh.setColorAt(nh, c);
        nh++;
      };
      /** A four-pointed twinkle at (x, y), size 0 to 1. */
      const addGlint = (x: number, y: number, size: number, turn: number): void => {
        q2.setFromAxisAngle(zAxis, turn);
        p.set(x, y, 0.9);
        s.setScalar(size);
        glints.mesh.setMatrixAt(ng++, m4.compose(p, q.copy(camQ).multiply(q2), s));
      };

      for (const it of list) {
        if (it.taken) continue;
        const ph = it.id * 1.618;
        if (it.kind === 'coin') {
          const big = it.value > 1;
          const bob = Math.sin(t * 2.2 + ph) * (big ? 0.35 : 0.2);
          p.set(it.x, it.y + bob, 0);
          e.set(0, t * (big ? 1.6 : 2.6) + ph, Math.sin(t * 1.3 + ph) * 0.08);
          q.setFromEuler(e);
          if (big) {
            s.setScalar(BIG_SCALE);
            bigs.mesh.setMatrixAt(nb++, m4.compose(p, q, s));
            addHalo(it.x, it.y + bob, 12.5 + Math.sin(t * 3 + ph) * 0.7, haloBig, t * 0.35 + ph);
            // Twinkles: they pop up and turn at the medal's upper edge.
            const k = Math.max(0, Math.sin(t * 2.7 + ph * 2));
            if (k > 0.05) addGlint(it.x + 1.2, it.y + bob + 1.5, 0.3 + 1.7 * k * k * k, t * 1.5 + ph);
          } else {
            s.setScalar(1);
            coins.mesh.setMatrixAt(nc++, m4.compose(p, q, s));
            addHalo(it.x, it.y + bob, 6.4, haloCoin, t * 0.25 + ph);
            // A twinkle each time the coin's face comes round.
            const k = Math.max(0, Math.cos(t * 2.6 + ph));
            if (k > 0.8) addGlint(it.x - 0.75, it.y + bob + 0.8, 1.15 * (k - 0.8) * 5, 0.4 + ph);
          }
        } else if (it.kind === 'fuel') {
          const bob = Math.sin(t * 1.8 + ph) * 0.35;
          p.set(it.x, it.y + bob, 0);
          e.set(Math.sin(t * 1.1 + ph) * 0.12, Math.sin(t * 0.7 + ph) * 0.55 - 0.25, Math.sin(t * 1.8 + ph + 0.8) * 0.16);
          q.setFromEuler(e);
          // Past the spaceport the cans are the big ones (they fill more).
          const big = it.x >= DOCK_X;
          s.setScalar(big ? 1.6 : 1.1);
          fuels.mesh.setMatrixAt(nf++, m4.compose(p, q, s));
          addHalo(it.x, it.y + bob, big ? 14.5 : 10, haloFuel, -t * 0.25 + ph);
        } else {
          const r = Math.max(1, it.radius);
          const pulse = Math.sin(t * 4 + ph);
          p.set(it.x, it.y, 0);
          e.set(t * 0.9 + ph, 0, 0);
          q.setFromEuler(e);
          s.setScalar(r * (1 + pulse * 0.035));
          rings.mesh.setMatrixAt(nr, m4.compose(p, q, s));
          rings.mesh.setColorAt(nr, col.setScalar(0.92 + pulse * 0.14));
          // The air inside: rushes forward, over and over.
          const go = (t * 1.6 + ph) % 1;
          p.x += (go - 0.5) * r * 0.7;
          e.set(-t * 1.7 + ph, 0, 0);
          q.setFromEuler(e);
          s.set(r * (0.5 + Math.sin(go * Math.PI) * 0.7), r * 0.9, r * 0.9);
          rushes.mesh.setMatrixAt(nr, m4.compose(p, q, s));
          nr++;
        }
      }
      coins.finish(nc);
      bigs.finish(nb);
      fuels.finish(nf);
      rings.finish(nr);
      rushes.finish(nr);
      halos.finish(nh);
      glints.finish(ng);
    },
    dispose() {
      for (const pool of [coins, bigs, fuels, rings, rushes, halos, glints]) pool.dispose();
      for (const g of Object.values(geos)) g.dispose();
      haloMat.dispose();
      rushMat.dispose();
      rays.dispose();
    },
  };
}
