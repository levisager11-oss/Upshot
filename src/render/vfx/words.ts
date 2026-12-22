/**
 * The sound words of a comic: BOING! on a skip, SPLASH! on water, POW! when it crunches. Each is a
 * jagged burst with a drawn word on it that pops up beside the rocket and is gone in a second. The
 * pictures are drawn once, when a word is first needed (or a moment before, see warm()).
 */
import * as THREE from 'three';
import { ACCENT } from '../style';
import { WORDS } from '../../strings/flight';
import { COVER } from './particles';

export type Word = keyof typeof WORDS;

const W = 512;
const H = 320;
const LOOK: Record<Word, { ink: string; fill: string; burst: string; edge: string; tilt: number }> = {
  launch: { ink: '#2b1f4a', fill: '#ffe14d', burst: '#ff5a3c', edge: '#ffffff', tilt: -0.12 },
  skip: { ink: '#2b1f4a', fill: '#ffffff', burst: '#ff9a2e', edge: '#ffe14d', tilt: 0.08 },
  splash: { ink: '#14305c', fill: '#ffffff', burst: '#2fb0f0', edge: '#c8f4ff', tilt: -0.07 },
  crash: { ink: '#2b1f4a', fill: '#ffe14d', burst: '#f0355a', edge: '#ffffff', tilt: 0.1 },
  rock: { ink: '#2b1f4a', fill: '#ffffff', burst: '#8a5cf0', edge: '#ffe14d', tilt: -0.1 },
  chain: { ink: '#2b1f4a', fill: '#fff6c8', burst: '#ff6a2e', edge: '#ffc533', tilt: -0.08 },
  gate: { ink: '#1b2a6a', fill: '#ffffff', burst: '#17b8c8', edge: '#ffe14d', tilt: 0.06 },
  snap: { ink: '#2b1f4a', fill: '#ffffff', burst: '#3cc46a', edge: '#e8ffd0', tilt: 0.09 },
  chute: { ink: '#2b1f4a', fill: '#ffffff', burst: '#f2588a', edge: '#ffe14d', tilt: -0.06 },
};

function draw(word: Word): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const look = LOOK[word];
  const text = WORDS[word];
  g.translate(W / 2, H / 2);
  g.rotate(look.tilt);
  // A burst with uneven points, twice: the edge and the paint inside.
  const points = 15;
  const burst = (k: number): void => {
    g.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
      const wob = 1 + 0.16 * Math.sin(i * 2.7 + text.length) + 0.08 * Math.sin(i * 5.1);
      const r = (i % 2 ? 0.66 : 1) * k * (i % 2 ? 1 : wob);
      const x = Math.cos(a) * r * 212;
      const y = Math.sin(a) * r * 122;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
  };
  g.lineJoin = 'round';
  burst(1);
  g.lineWidth = 26;
  g.strokeStyle = look.ink;
  g.stroke();
  g.lineWidth = 12;
  g.strokeStyle = look.edge;
  g.stroke();
  g.fillStyle = look.burst;
  g.fill();
  // Dots of the printing screen, bigger toward the bottom.
  g.save();
  g.clip();
  g.fillStyle = look.edge;
  g.globalAlpha = 0.45;
  for (let y = -130, row = 0; y < 130; y += 13, row++) {
    for (let x = -230 + (row % 2) * 7.5; x < 230; x += 15) {
      const r = Math.max(0, (y + 60) / 190) * 6.5;
      if (r > 0.6) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    }
  }
  g.restore();
  // The word, as big as fits.
  let size = 150;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  do { g.font = `400 ${size}px Bangers, "Lilita One", Impact, sans-serif`; size -= 4; } while (g.measureText(text).width > 330 && size > 40);
  g.save();
  g.transform(1, 0, -0.12, 1, 0, 0);
  g.lineJoin = 'round';
  g.fillStyle = g.strokeStyle = look.ink;
  g.lineWidth = 22;
  for (let k = 0; k <= 9; k += 3) g.strokeText(text, k, 4 + k);
  g.fillStyle = look.fill;
  g.fillText(text, 0, 4);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const LIFE = 0.95;

export class Words {
  readonly root = new THREE.Group();
  private readonly tex = new Map<Word, THREE.CanvasTexture>();
  private readonly slots: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; age: number; x: number; y: number; vx: number; vy: number; size: number; roll: number }[] = [];
  private last = -10;

  constructor() {
    const geo = new THREE.PlaneGeometry(1, H / W);
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, color: ACCENT.white, ...COVER, blendSrc: THREE.SrcAlphaFactor });
      mat.color.set(0xffffff);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 9;
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.root.add(mesh);
      this.slots.push({ mesh, mat, age: LIFE, x: 0, y: 0, vx: 0, vy: 0, size: 1, roll: 0 });
    }
  }

  private picture(word: Word): THREE.CanvasTexture {
    let t = this.tex.get(word);
    if (!t) this.tex.set(word, (t = draw(word)));
    return t;
  }

  /** Draws the words that come up first, before they are needed. */
  warm(): void {
    if (typeof document === 'undefined') return;
    for (const w of ['launch', 'skip', 'splash', 'crash'] as const) this.picture(w);
  }

  /** Shows a word at x, y (m), `size` metres wide, moving on with vx, vy. Not more than one in `gap` seconds. */
  say(word: Word, x: number, y: number, size: number, vx: number, vy: number, time: number, gap = 1.1): void {
    if (typeof document === 'undefined' || time - this.last < gap) return;
    this.last = time;
    const s = this.slots.reduce((a, b) => (b.age > a.age ? b : a));
    s.mat.map = this.picture(word);
    s.mat.needsUpdate = true;
    Object.assign(s, { age: 0, x, y, vx, vy, size, roll: (Math.random() - 0.5) * 0.24 });
  }

  update(dt: number, camera: THREE.Camera, still: boolean): void {
    for (const s of this.slots) {
      if (s.age >= LIFE) { s.mesh.visible = false; continue; }
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const t = Math.min(1, s.age / LIFE);
      // Pops up too big, settles, is snatched away.
      const inn = Math.min(1, s.age / 0.13);
      const over = 1 + 0.22 * Math.sin(Math.min(1, s.age / 0.3) * Math.PI);
      const out = t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1;
      const k = still ? 1 : inn * over * out;
      s.mesh.visible = k > 0.02;
      s.mat.opacity = still ? Math.min(1, (1 - t) * 4) : 1;
      s.mesh.position.set(s.x, s.y, 3);
      s.mesh.quaternion.copy(camera.quaternion);
      s.mesh.rotateZ(s.roll + (still ? 0 : Math.sin(s.age * 26) * 0.05 * (1 - t)));
      s.mesh.scale.setScalar(s.size * k);
    }
  }

  clear(): void {
    for (const s of this.slots) { s.age = LIFE; s.mesh.visible = false; }
    this.last = -10;
  }
}
