import * as THREE from 'three';
import { Interactive3DCustomPrimitive, Interactive3DReadout } from '../../../types';
import { ThreeSceneController, createMetricFloorTexture, disposeObject3D } from './sharedTextures';

interface PrimitiveRuntimeEntry {
  spec: Interactive3DCustomPrimitive;
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  baseScale: THREE.Vector3;
}

function createGeometryForPrimitive(shape: Interactive3DCustomPrimitive['shape']): THREE.BufferGeometry {
  switch (shape) {
    case 'sphere':
      return new THREE.SphereGeometry(0.65, 28, 22);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1.3, 24);
    case 'cone':
      return new THREE.ConeGeometry(0.6, 1.35, 24);
    case 'torus':
      return new THREE.TorusGeometry(0.65, 0.2, 16, 36);
    case 'plane':
      return new THREE.PlaneGeometry(3.2, 3.2);
    case 'box':
    default:
      return new THREE.BoxGeometry(1.1, 1.1, 1.1);
  }
}

/**
 * Safe declarative custom 3D primitive scene builder.
 * Rejects arbitrary JavaScript/HTML strings and drives motion strictly from validated schema fields.
 */
export function buildCustomPrimitivesScene(
  scene: THREE.Scene,
  isDark: boolean,
  initialParams: Record<string, any>,
  primitives: Interactive3DCustomPrimitive[] = []
): ThreeSceneController {
  const root = new THREE.Group();
  scene.add(root);

  const floorTex = createMetricFloorTexture(isDark);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 18),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9, metalness: 0.05 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.05;
  floor.receiveShadow = true;
  root.add(floor);

  const entries: PrimitiveRuntimeEntry[] = [];
  const safeList = Array.isArray(primitives) && primitives.length > 0
    ? primitives.slice(0, 48)
    : [
        {
          id: 'core_body',
          shape: 'sphere' as const,
          position: [0, 1.6, 0] as [number, number, number],
          scale: [1.3, 1.3, 1.3] as [number, number, number],
          color: '#3b82f6',
          spinSpeed: 0.7,
        },
        {
          id: 'orbit_ring',
          shape: 'torus' as const,
          position: [0, 1.6, 0] as [number, number, number],
          rotation: [1.1, 0.3, 0] as [number, number, number],
          scale: [2.1, 2.1, 2.1] as [number, number, number],
          color: '#38bdf8',
          spinSpeed: -0.9,
        },
      ];

  let selectedId = safeList[0]?.id || 'core_body';
  let currentParams = { ...initialParams };

  safeList.forEach((item) => {
    const geo = createGeometryForPrimitive(item.shape);
    const opacity = typeof item.opacity === 'number' ? Math.max(0.15, Math.min(1, item.opacity)) : 1;
    const mat = new THREE.MeshStandardMaterial({
      color: item.color || '#3b82f6',
      metalness: typeof item.metalness === 'number' ? Math.max(0, Math.min(1, item.metalness)) : 0.2,
      roughness: typeof item.roughness === 'number' ? Math.max(0.05, Math.min(1, item.roughness)) : 0.4,
      transparent: opacity < 1,
      opacity,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const pos = item.position || [0, 1, 0];
    const rot = item.rotation || [0, 0, 0];
    const scl = item.scale || [1, 1, 1];
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.scale.set(scl[0], scl[1], scl[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.partId = item.id;
    root.add(mesh);

    entries.push({
      spec: item,
      mesh,
      basePos: mesh.position.clone(),
      baseScale: mesh.scale.clone(),
    });
  });

  const applyParamTransforms = (elapsed: number, dt: number, isPlaying: boolean) => {
    const speedMul = Number(currentParams.speed ?? 1);
    const globalScale = Number(currentParams.scale ?? 1);

    entries.forEach((entry) => {
      const s = entry.spec;
      const scaleVal = s.scaleParamId && typeof currentParams[s.scaleParamId] === 'number'
        ? Number(currentParams[s.scaleParamId])
        : globalScale;
      const clampedScale = Math.max(0.25, Math.min(3.0, scaleVal));
      entry.mesh.scale.copy(entry.baseScale).multiplyScalar(clampedScale);

      const moveOffset = s.moveXParamId && typeof currentParams[s.moveXParamId] === 'number'
        ? Number(currentParams[s.moveXParamId])
        : 0;

      if (s.orbitRadius && s.orbitRadius > 0) {
        const ang = elapsed * (s.orbitSpeed || 0.8) * speedMul;
        entry.mesh.position.set(
          Math.cos(ang) * s.orbitRadius + moveOffset,
          entry.basePos.y,
          Math.sin(ang) * s.orbitRadius
        );
      } else {
        const bob = s.bobAmplitude ? Math.sin(elapsed * (s.bobSpeed || 2) * speedMul) * s.bobAmplitude : 0;
        entry.mesh.position.set(entry.basePos.x + moveOffset, entry.basePos.y + bob, entry.basePos.z);
      }

      if (isPlaying) {
        const spinRate = s.spinParamId && typeof currentParams[s.spinParamId] === 'number'
          ? Number(currentParams[s.spinParamId])
          : s.spinSpeed || 0;
        entry.mesh.rotation.y += spinRate * speedMul * dt;
      }
    });
  };

  applyParamTransforms(0, 0, false);

  return {
    update(dt, elapsed, params, isPlaying) {
      currentParams = params;
      applyParamTransforms(elapsed, dt, isPlaying);
    },
    setParams(params) {
      currentParams = params;
      applyParamTransforms(0, 0, false);
    },
    handleClick(raycaster) {
      const hits = raycaster.intersectObjects(
        entries.map((e) => e.mesh),
        false
      );
      if (hits.length > 0) {
        const id = hits[0].object.userData.partId as string | undefined;
        if (id) {
          selectedId = id;
          return { selectedPartId: id };
        }
      }
      return null;
    },
    getReadouts(): Interactive3DReadout[] {
      const firstNumericKey = Object.keys(currentParams).find((k) => typeof currentParams[k] === 'number');
      return [
        { id: 'objects', label: '3D Objects', value: `${entries.length}`, accent: 'blue' },
        { id: 'selected', label: 'Focused Element', value: selectedId, accent: 'cyan' },
        ...(firstNumericKey
          ? [{
              id: 'primary',
              label: firstNumericKey.replace(/_/g, ' '),
              value: Number(currentParams[firstNumericKey]).toFixed(2),
              accent: 'emerald' as const,
            }]
          : []),
      ];
    },
    reset() {
      entries.forEach((e) => {
        e.mesh.position.copy(e.basePos);
        e.mesh.scale.copy(e.baseScale);
      });
      applyParamTransforms(0, 0, false);
    },
    dispose() {
      scene.remove(root);
      disposeObject3D(root);
      floorTex.dispose();
    },
  };
}
