/**
 * Pickups, all instanced: gold coins that spin, big gem coins with a glint, coral fuel cans that
 * bob and tilt, and boost rings that pulse. Every pickup sits on a soft warm halo (one instanced
 * mesh of camera-facing quads) so it reads against bright and dark skies alike.
 * Draw calls: coins, big coins, fuel cans, rings, halos, glints (6). Nothing is allocated per frame.
 */
import * as THREE from 'three';
import { DOCK_X } from '../../core/constants';
import type { LivePickup } from '../../core/types';
import type { PickupView, RenderCore } from '../contracts';
import { ACCENT, HERO_SELF, glow, softDotTexture, toon } from '../style';
import { BIG_SCALE, bigCoinGeometry, coinGeometry, fuelGeometry, glintGeometry, quad, ringGeometry } from './pickups/shapes';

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

export function createPickupView(core: RenderCore): PickupView {
  const root = new THREE.Group();
  root.name = 'pickups';
  // A little warm light of their own so coins and cans stay bright under blue night light.
  const coinMat = toon({ self: HERO_SELF, noFog: true, rim: 1.2, emissive: 0x9a6400, emissiveStrength: 1.8 });
  const fuelMat = toon({ self: HERO_SELF, noFog: true, rim: 1.2, emissive: 0x701a0a, emissiveStrength: 1.6 });
  const ringMat = glow(0xffffff, 1.25, { vertexColors: true });
  // Additive: a warm glow at night and in the sunset, a soft brightening on bright skies.
  const haloMat = new THREE.MeshBasicMaterial({ map: softDotTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const glintMat = glow(ACCENT.coinLight, 2.2, { additive: true });

  const geos = { coin: coinGeometry(), big: bigCoinGeometry(), fuel: fuelGeometry(), ring: ringGeometry(), halo: quad(1), glint: glintGeometry() };
  // Halos go first so the pickups draw over them.
  const halos = new Pool(root, geos.halo, haloMat, true, 64, 4);
  const coins = new Pool(root, geos.coin, coinMat, false, 64);
  const bigs = new Pool(root, geos.big, coinMat, false, 16);
  const fuels = new Pool(root, geos.fuel, fuelMat, false, 16);
  const rings = new Pool(root, geos.ring, ringMat, true, 16);
  const glints = new Pool(root, geos.glint, glintMat, false, 16, 6);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const col = new THREE.Color();
  const haloCoin = new THREE.Color(0xffa830);
  const haloBig = new THREE.Color(0xffc040);
  const haloFuel = new THREE.Color(0xff6a40);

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
      glints.ensure(nb);
      nc = nb = nf = nr = 0;
      const camQ = core.camera.quaternion;

      const addHalo = (x: number, y: number, size: number, c: THREE.Color, strength: number): void => {
        p.set(x, y, -2);
        s.set(size, size, 1);
        halos.mesh.setMatrixAt(nh, m4.compose(p, camQ, s));
        halos.mesh.setColorAt(nh, col.copy(c).multiplyScalar(strength));
        nh++;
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
            addHalo(it.x, it.y + bob, 9.5 + Math.sin(t * 3 + ph) * 0.6, haloBig, 0.85);
            // Glint: pops on and off, turning, at the gem's upper edge.
            const k = Math.max(0, Math.sin(t * 2.7 + ph * 2));
            const size = 0.4 + 1.6 * k * k * k;
            q2.setFromAxisAngle(zAxis, t * 1.5 + ph);
            q.copy(camQ).multiply(q2);
            p.set(it.x + 0.9, it.y + bob + 1.1, 0.8);
            s.set(size, size, size);
            glints.mesh.setMatrixAt(ng++, m4.compose(p, q, s));
          } else {
            s.setScalar(1);
            coins.mesh.setMatrixAt(nc++, m4.compose(p, q, s));
            addHalo(it.x, it.y + bob, 6.2, haloCoin, 0.7);
          }
        } else if (it.kind === 'fuel') {
          const bob = Math.sin(t * 1.8 + ph) * 0.35;
          p.set(it.x, it.y + bob, 0);
          e.set(Math.sin(t * 1.1 + ph) * 0.12, Math.sin(t * 0.7 + ph) * 0.55 - 0.25, Math.sin(t * 1.8 + ph + 0.8) * 0.16);
          q.setFromEuler(e);
          // Past the spaceport the cans are the big ones (they fill more).
          const big = it.x >= DOCK_X;
          s.setScalar(big ? 1.75 : 1.2);
          fuels.mesh.setMatrixAt(nf++, m4.compose(p, q, s));
          addHalo(it.x, it.y + bob, big ? 13 : 9, haloFuel, big ? 0.85 : 0.7);
        } else {
          const r = Math.max(1, it.radius);
          const pulse = Math.sin(t * 4 + ph);
          p.set(it.x, it.y, 0);
          e.set(t * 0.9 + ph, 0, 0);
          q.setFromEuler(e);
          s.setScalar(r * (1 + pulse * 0.035));
          rings.mesh.setMatrixAt(nr, m4.compose(p, q, s));
          rings.mesh.setColorAt(nr, col.setScalar(0.85 + pulse * 0.2));
          nr++;
        }
      }
      coins.finish(nc);
      bigs.finish(nb);
      fuels.finish(nf);
      rings.finish(nr);
      halos.finish(nh);
      glints.finish(ng);
    },
    dispose() {
      for (const pool of [coins, bigs, fuels, rings, halos, glints]) pool.dispose();
      for (const g of Object.values(geos)) g.dispose();
      haloMat.dispose();
    },
  };
}
