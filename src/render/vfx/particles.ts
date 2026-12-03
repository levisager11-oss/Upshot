/**
 * The particle pool: a fixed number of slots per batch, simulated on the CPU and drawn as
 * camera-facing quads in ONE instanced draw call per batch. Nothing is allocated while playing.
 *
 * Two batches: `glow` (premultiplied blending: each particle chooses between pure light and a
 * solid body with its `occl` value, so sparks glow at night and stay saturated on a bright sky)
 * and `soft` (normal blending: smoke, dust, droplets, confetti).
 */
import * as THREE from 'three';
import type { World } from '../../core/contracts';
import { softDotTexture } from '../style';

/** Particle shapes, drawn in the fragment shader. */
export const SHAPE = {
  dot: 0, // soft round glow (the style kit's soft dot)
  spark: 1, // four-point twinkle
  plus: 2, // chunky "+" with a white heart
  chunk: 3, // rounded square (pebbles, debris, confetti)
  puff: 4, // toy cloud ball, lit from above
  star: 5, // cartoon five-point star
  drop: 6, // round droplet with a highlight
} as const;

/** Behaviour flags. */
export const FLAG = {
  /** Bounces off the ground (pebbles, debris); disappears in water. */
  bounce: 1,
  /** Twinkles (fireflies, star dust). */
  flicker: 2,
  /** Confetti: tumbles (its height wobbles) and sways. */
  flutter: 4,
  /** Ambient mote: counted, and recycled once it leaves the screen. */
  mote: 8,
  /** Streaks by its speed relative to the rocket instead of its own (motes). */
  relStretch: 16,
  /** Sits on the water: dies when it sinks below y = 0. */
  sink: 32,
} as const;

/**
 * What to spawn. The caller fills one shared Spec (no allocations) and passes it to spawn().
 * Colours are linear RGB (THREE.Color's r, g, b).
 */
export class Spec {
  x = 0; y = 0; z = 0;
  vx = 0; vy = 0; vz = 0;
  /** Seconds alive; delay: seconds before it appears (it waits, frozen and invisible). */
  life = 1; delay = 0;
  size0 = 1; size1 = 1;
  r = 1; g = 1; b = 1;
  r1 = 1; g1 = 1; b1 = 1;
  alpha = 1;
  /** Share of the life spent fading in, and how hard it fades out (1 = linear, 2 = late). */
  fadeIn = 0.05; fadeOut = 1;
  /** Per second: velocity lost to drag (0..), gravity (m/s², negative = down). */
  drag = 0; grav = 0;
  /** Streak: stretch = velocity × this (s), capped at maxStretch metres. */
  stretch = 0; maxStretch = 40;
  rot = 0; spin = 0;
  shape: number = SHAPE.dot;
  /** Height/width of the quad (confetti strips < 1). */
  aspect = 1;
  /** Glow batch only: 0 = pure light, 1 = solid. */
  occl = 0;
  flags = 0;

  reset(): this {
    this.x = this.y = this.z = this.vx = this.vy = this.vz = 0;
    this.life = 1; this.delay = 0;
    this.size0 = this.size1 = 1;
    this.r = this.g = this.b = this.r1 = this.g1 = this.b1 = 1;
    this.alpha = 1; this.fadeIn = 0.05; this.fadeOut = 1;
    this.drag = 0; this.grav = 0; this.stretch = 0; this.maxStretch = 40;
    this.rot = 0; this.spin = 0; this.shape = SHAPE.dot; this.aspect = 1; this.occl = 0; this.flags = 0;
    return this;
  }

  color(c: THREE.Color, end: THREE.Color = c): this {
    this.r = c.r; this.g = c.g; this.b = c.b;
    this.r1 = end.r; this.g1 = end.g; this.b1 = end.b;
    return this;
  }
}

const VERT = /* glsl */ `
attribute vec4 iA; // position, size
attribute vec4 iB; // stretch (world vector), rotation
attribute vec4 iC; // colour, alpha
attribute vec4 iD; // shape, aspect, occlusion, -
varying vec2 vUv;
varying vec4 vColor;
varying float vShape;
varying float vOccl;
void main() {
  vec4 mv = modelViewMatrix * vec4( iA.xyz, 1.0 );
  float size = iA.w;
  vec2 st = ( modelViewMatrix * vec4( iB.xyz, 0.0 ) ).xy;
  float sl = length( st );
  vec2 ax;
  if ( sl > 0.001 ) ax = st / sl;
  else ax = vec2( cos( iB.w ), sin( iB.w ) );
  vec2 ay = vec2( -ax.y, ax.x );
  mv.xy += ax * ( position.x * ( size + sl ) - sl * 0.5 ) + ay * position.y * size * iD.y;
  vUv = position.xy + 0.5;
  vColor = iC;
  vShape = iD.x;
  vOccl = iD.z;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uDot;
uniform float uPremul;
varying vec2 vUv;
varying vec4 vColor;
varying float vShape;
varying float vOccl;

float sdBox( vec2 p, vec2 b ) {
  vec2 d = abs( p ) - b;
  return length( max( d, 0.0 ) ) + min( max( d.x, d.y ), 0.0 );
}
float sdStar5( vec2 p, float r, float rf ) {
  const vec2 k1 = vec2( 0.809016994375, -0.587785252292 );
  const vec2 k2 = vec2( -k1.x, k1.y );
  p.x = abs( p.x );
  p -= 2.0 * max( dot( k1, p ), 0.0 ) * k1;
  p -= 2.0 * max( dot( k2, p ), 0.0 ) * k2;
  p.x = abs( p.x );
  p.y -= r;
  vec2 ba = rf * vec2( -k1.y, k1.x ) - vec2( 0.0, 1.0 );
  float h = clamp( dot( p, ba ) / dot( ba, ba ), 0.0, r );
  return length( p - ba * h ) * sign( p.y * ba.x - p.x * ba.y );
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  int sh = int( vShape + 0.5 );
  vec3 col = vColor.rgb;
  float a;
  if ( sh == 0 ) {
    a = texture2D( uDot, vUv ).a;
  } else if ( sh == 1 ) {
    vec2 q = abs( p );
    float rays = max( exp( -q.x * 16.0 ) * ( 1.0 - q.y ), exp( -q.y * 16.0 ) * ( 1.0 - q.x ) );
    float core = exp( -dot( p, p ) * 9.0 );
    a = clamp( rays + core, 0.0, 1.0 );
    col = mix( col, vec3( 1.0 ), core * 0.3 );
  } else if ( sh == 2 ) {
    vec2 q = abs( p );
    float d = min( sdBox( q, vec2( 0.2, 0.72 ) ), sdBox( q, vec2( 0.72, 0.2 ) ) ) - 0.12;
    a = 1.0 - smoothstep( -0.04, 0.04, d );
    // Coral body, a bright rim and a soft highlight at the top left.
    col = mix( col, vec3( 1.0, 0.97, 0.9 ), smoothstep( -0.1, -0.03, d ) );
    col = mix( col, vec3( 1.0 ), 0.35 * smoothstep( 0.2, -0.6, p.x - p.y ) * step( d, -0.1 ) );
  } else if ( sh == 3 ) {
    float d = sdBox( p, vec2( 0.55 ) ) - 0.3;
    a = 1.0 - smoothstep( -0.06, 0.04, d );
    col *= 0.8 + 0.35 * vUv.y;
  } else if ( sh == 4 ) {
    float d = length( p );
    a = 1.0 - smoothstep( 0.55, 1.0, d );
    col *= 0.86 + 0.24 * smoothstep( -0.8, 0.8, p.y - p.x * 0.3 );
  } else if ( sh == 5 ) {
    float d = sdStar5( vec2( p.x, -p.y ) * 1.05, 0.88, 0.5 );
    a = ( 1.0 - smoothstep( -0.05, 0.03, d ) ) + exp( -max( d, 0.0 ) * 9.0 ) * 0.35;
    col = mix( col, vec3( 1.0, 0.98, 0.85 ), 0.55 * exp( -dot( p, p ) * 10.0 ) );
    col = mix( col, vec3( 1.0, 0.98, 0.9 ), smoothstep( -0.09, -0.02, d ) );
  } else {
    float d = length( p );
    a = 1.0 - smoothstep( 0.72, 0.95, d );
    float hl = exp( -dot( p - vec2( -0.3, 0.35 ), p - vec2( -0.3, 0.35 ) ) * 14.0 );
    col = mix( col, vec3( 1.0 ), hl * 0.7 );
  }
  a *= vColor.a;
  if ( a < 0.004 ) discard;
  // Convert to the output colour space before premultiplying, so faint parts keep their hue.
  vec3 outCol = linearToOutputTexel( vec4( col, 1.0 ) ).rgb;
  if ( uPremul > 0.5 ) gl_FragColor = vec4( outCol * a, a * vOccl );
  else gl_FragColor = vec4( outCol, a );
}
`;

/** One batch of particles: one instanced draw call. */
export class Batch {
  readonly mesh: THREE.Mesh;
  n = 0;
  readonly cap: number;
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly aA: THREE.InstancedBufferAttribute;
  private readonly aB: THREE.InstancedBufferAttribute;
  private readonly aC: THREE.InstancedBufferAttribute;
  private readonly aD: THREE.InstancedBufferAttribute;
  private readonly attrs: THREE.InstancedBufferAttribute[];
  /* Simulation state, one slot per particle (structure of arrays). */
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly age: Float32Array;
  private readonly life: Float32Array;
  private readonly size: Float32Array; // size0, size1
  private readonly col: Float32Array; // r0 g0 b0 r1 g1 b1
  private readonly fade: Float32Array; // alpha, fadeIn, fadeOut
  private readonly mot: Float32Array; // drag, grav, stretch, maxStretch
  private readonly spin: Float32Array; // rot, spin
  private readonly look: Float32Array; // shape, aspect, occl, seed
  private readonly flags: Uint8Array;
  /** Live motes in this batch (recounted every update). */
  motes = 0;

  constructor(cap: number, premultiplied: boolean) {
    this.cap = cap;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (name: string): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    };
    this.aA = attr('iA');
    this.aB = attr('iB');
    this.aC = attr('iC');
    this.aD = attr('iD');
    this.attrs = [this.aA, this.aB, this.aC, this.aD];
    geo.instanceCount = 0;
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uDot: { value: softDotTexture() }, uPremul: { value: premultiplied ? 1 : 0 } },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: false,
      toneMapped: false,
    });
    if (premultiplied) {
      mat.blending = THREE.CustomBlending;
      mat.blendSrc = THREE.OneFactor;
      mat.blendDst = THREE.OneMinusSrcAlphaFactor;
      mat.blendSrcAlpha = THREE.OneFactor;
      mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    }
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = premultiplied ? 8 : 4;

    this.pos = new Float32Array(cap * 3);
    this.vel = new Float32Array(cap * 3);
    this.age = new Float32Array(cap);
    this.life = new Float32Array(cap);
    this.size = new Float32Array(cap * 2);
    this.col = new Float32Array(cap * 6);
    this.fade = new Float32Array(cap * 3);
    this.mot = new Float32Array(cap * 4);
    this.spin = new Float32Array(cap * 2);
    this.look = new Float32Array(cap * 4);
    this.flags = new Uint8Array(cap);
  }

  spawn(s: Spec): boolean {
    if (this.n >= this.cap) return false;
    const i = this.n++;
    const i2 = i * 2, i3 = i * 3, i4 = i * 4, i6 = i * 6;
    this.pos[i3] = s.x; this.pos[i3 + 1] = s.y; this.pos[i3 + 2] = s.z;
    this.vel[i3] = s.vx; this.vel[i3 + 1] = s.vy; this.vel[i3 + 2] = s.vz;
    this.age[i] = -s.delay;
    this.life[i] = Math.max(0.02, s.life);
    this.size[i2] = s.size0; this.size[i2 + 1] = s.size1;
    this.col[i6] = s.r; this.col[i6 + 1] = s.g; this.col[i6 + 2] = s.b;
    this.col[i6 + 3] = s.r1; this.col[i6 + 4] = s.g1; this.col[i6 + 5] = s.b1;
    this.fade[i3] = s.alpha; this.fade[i3 + 1] = Math.max(0.001, s.fadeIn); this.fade[i3 + 2] = s.fadeOut;
    this.mot[i4] = s.drag; this.mot[i4 + 1] = s.grav; this.mot[i4 + 2] = s.stretch; this.mot[i4 + 3] = s.maxStretch;
    this.spin[i2] = s.rot; this.spin[i2 + 1] = s.spin;
    this.look[i4] = s.shape; this.look[i4 + 1] = s.aspect; this.look[i4 + 2] = s.occl; this.look[i4 + 3] = Math.random() * 100;
    this.flags[i] = s.flags;
    return true;
  }

  /** Moves slot `from` into slot `to` (to remove `to`). */
  private move(from: number, to: number): void {
    const f2 = from * 2, t2 = to * 2, f3 = from * 3, t3 = to * 3, f4 = from * 4, t4 = to * 4, f6 = from * 6, t6 = to * 6;
    for (let k = 0; k < 3; k++) {
      this.pos[t3 + k] = this.pos[f3 + k];
      this.vel[t3 + k] = this.vel[f3 + k];
      this.fade[t3 + k] = this.fade[f3 + k];
    }
    for (let k = 0; k < 2; k++) {
      this.size[t2 + k] = this.size[f2 + k];
      this.spin[t2 + k] = this.spin[f2 + k];
    }
    for (let k = 0; k < 4; k++) {
      this.mot[t4 + k] = this.mot[f4 + k];
      this.look[t4 + k] = this.look[f4 + k];
    }
    for (let k = 0; k < 6; k++) this.col[t6 + k] = this.col[f6 + k];
    this.age[to] = this.age[from];
    this.life[to] = this.life[from];
    this.flags[to] = this.flags[from];
  }

  /**
   * Advances every particle and writes the draw buffers.
   * rvx, rvy: the rocket's velocity (for motes that streak by relative speed).
   * isOff(x, y, z): true when a mote has left the screen.
   */
  update(dt: number, time: number, world: World, rvx: number, rvy: number, isOff: (x: number, y: number, z: number) => boolean): void {
    const { pos, vel, age, life, size, col, fade, mot, spin, look, flags } = this;
    const A = this.aA.array as Float32Array;
    const B = this.aB.array as Float32Array;
    const C = this.aC.array as Float32Array;
    const D = this.aD.array as Float32Array;
    let motes = 0;
    let i = 0;
    while (i < this.n) {
      const i2 = i * 2, i3 = i * 3, i4 = i * 4, i6 = i * 6;
      const fl = flags[i];
      let a = age[i] + dt;
      age[i] = a;
      const L = life[i];
      let dead = a >= L;
      if (!dead && a >= 0) {
        const drag = mot[i4];
        if (drag > 0) {
          const k = Math.exp(-drag * dt);
          vel[i3] *= k; vel[i3 + 1] *= k; vel[i3 + 2] *= k;
        }
        vel[i3 + 1] += mot[i4 + 1] * dt;
        if (fl & FLAG.flutter) {
          // Confetti sways side to side as it falls.
          vel[i3] += Math.sin(time * 5 + look[i4 + 3]) * 14 * dt;
        }
        pos[i3] += vel[i3] * dt;
        pos[i3 + 1] += vel[i3 + 1] * dt;
        pos[i3 + 2] += vel[i3 + 2] * dt;
        spin[i2] += spin[i2 + 1] * dt;
        if (fl & FLAG.bounce) {
          const gy = world.groundHeight(pos[i3]);
          if (pos[i3 + 1] < gy) {
            if (world.surfaceAt(pos[i3]) === 'water') dead = true;
            else {
              pos[i3 + 1] = gy;
              vel[i3 + 1] = Math.abs(vel[i3 + 1]) * 0.42;
              vel[i3] *= 0.72;
              vel[i3 + 2] *= 0.72;
              spin[i2 + 1] *= 0.7;
            }
          }
        }
        if ((fl & FLAG.sink) && pos[i3 + 1] < 0 && vel[i3 + 1] < 0) dead = true;
        if (fl & FLAG.mote && isOff(pos[i3], pos[i3 + 1], pos[i3 + 2])) dead = true;
      }
      if (dead) {
        this.n--;
        if (i !== this.n) this.move(this.n, i);
        continue;
      }
      if (fl & FLAG.mote) motes++;

      // Draw data.
      const t = a < 0 ? 0 : a / L;
      const fi = fade[i3 + 1];
      let alpha = a < 0 ? 0 : fade[i3] * (t < fi ? t / fi : 1) * Math.pow(1 - t, fade[i3 + 2]);
      if (fl & FLAG.flicker) alpha *= 0.35 + 0.65 * Math.max(0, Math.sin(time * 3.1 + look[i4 + 3]));
      A[i4] = pos[i3]; A[i4 + 1] = pos[i3 + 1]; A[i4 + 2] = pos[i3 + 2];
      A[i4 + 3] = size[i2] + (size[i2 + 1] - size[i2]) * t;
      const sk = mot[i4 + 2];
      if (sk > 0) {
        let sx = vel[i3], sy = vel[i3 + 1];
        if (fl & FLAG.relStretch) { sx -= rvx; sy -= rvy; }
        sx *= sk; sy *= sk;
        let sz = vel[i3 + 2] * sk;
        const len = Math.sqrt(sx * sx + sy * sy + sz * sz);
        const cap = mot[i4 + 3];
        if (len > cap) { const k = cap / len; sx *= k; sy *= k; sz *= k; }
        B[i4] = sx; B[i4 + 1] = sy; B[i4 + 2] = sz;
      } else {
        B[i4] = B[i4 + 1] = B[i4 + 2] = 0;
      }
      B[i4 + 3] = spin[i2];
      C[i4] = col[i6] + (col[i6 + 3] - col[i6]) * t;
      C[i4 + 1] = col[i6 + 1] + (col[i6 + 4] - col[i6 + 1]) * t;
      C[i4 + 2] = col[i6 + 2] + (col[i6 + 5] - col[i6 + 2]) * t;
      C[i4 + 3] = alpha;
      D[i4] = look[i4];
      D[i4 + 1] = fl & FLAG.flutter ? look[i4 + 1] * (0.25 + 0.75 * Math.abs(Math.cos(time * 7 + look[i4 + 3]))) : look[i4 + 1];
      D[i4 + 2] = look[i4 + 2];
      i++;
    }
    this.motes = motes;
    this.flush();
  }

  private flush(): void {
    const n = this.n;
    this.geo.instanceCount = n;
    for (const attr of this.attrs) {
      attr.clearUpdateRanges();
      if (n > 0) {
        attr.addUpdateRange(0, n * 4);
        attr.needsUpdate = true;
      }
    }
    this.mesh.visible = n > 0;
  }

  clear(): void {
    this.n = 0;
    this.motes = 0;
    this.flush();
  }
}
