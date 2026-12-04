// A plain ground strip in the region's colours, used until the real scenery is built.
import * as THREE from 'three';
import type { RegionId } from '../../core/types';
import type { ChunkSpec, SceneryProvider } from '../contracts';
import { colorAt, cone, disposeGeometries, merge, paintLit, place, toon } from '../style';

export function standinScenery(region: RegionId): SceneryProvider {
  return {
    region,
    build(spec: ChunkSpec) {
      const group = new THREE.Group();
      const seg = 16;
      const geo = new THREE.PlaneGeometry(spec.x1 - spec.x0, 700, seg, 1).rotateX(-Math.PI / 2);
      const pos = geo.getAttribute('position');
      const colors = new Float32Array(pos.count * 3);
      const c = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + (spec.x0 + spec.x1) / 2;
        pos.setX(i, x);
        pos.setY(i, spec.world.groundHeight(x));
        pos.setZ(i, pos.getZ(i) - 250);
        colorAt(spec.world, x, spec.world.surfaceAt(x) === 'water' ? 'water' : 'ground', c);
        colors.set([c.r, c.g, c.b], i * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      group.add(new THREE.Mesh(geo, toon()));
      const props: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) {
        const x = spec.rng.range(spec.x0, spec.x1);
        const h = spec.rng.range(12, 40);
        props.push(paintLit(place(cone(h * 0.4, h, 7), { at: [x, spec.world.groundHeight(x), -spec.rng.range(40, 300)] }), colorAt(spec.world, x, 'near').getHex()));
      }
      group.add(new THREE.Mesh(merge(props), toon()));
      return group;
    },
    dispose: disposeGeometries,
  };
}
