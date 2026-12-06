import * as THREE from 'three';
import { Interactive3DReadout } from '../../../types';
import {
  ThreeSceneController,
  createPlanetTexture,
  createSaturnRingTexture,
  disposeObject3D,
} from './sharedTextures';

interface PlanetDef {
  id: string;
  name: string;
  radius: number;
  semiMajor: number;
  basePeriodDays: number;
  distanceAU: string;
  velocityKmS: string;
  primaryHex: string;
  secondaryHex: string;
  banded?: boolean;
  hasRings?: boolean;
  hasMoon?: boolean;
  tilt: number;
}

const PLANETS: PlanetDef[] = [
  { id: 'mercury', name: 'Mercury', radius: 0.24, semiMajor: 3.4, basePeriodDays: 88, distanceAU: '0.39 AU', velocityKmS: '47.4 km/s', primaryHex: '#94a3b8', secondaryHex: '#64748b', tilt: 0.01 },
  { id: 'venus', name: 'Venus', radius: 0.38, semiMajor: 4.9, basePeriodDays: 225, distanceAU: '0.72 AU', velocityKmS: '35.0 km/s', primaryHex: '#eab308', secondaryHex: '#ca8a04', banded: true, tilt: 3.09 },
  { id: 'earth', name: 'Earth', radius: 0.42, semiMajor: 6.7, basePeriodDays: 365, distanceAU: '1.00 AU', velocityKmS: '29.8 km/s', primaryHex: '#2563eb', secondaryHex: '#16a34a', hasMoon: true, tilt: 0.41 },
  { id: 'mars', name: 'Mars', radius: 0.30, semiMajor: 8.6, basePeriodDays: 687, distanceAU: '1.52 AU', velocityKmS: '24.1 km/s', primaryHex: '#ea580c', secondaryHex: '#9a3412', tilt: 0.44 },
  { id: 'jupiter', name: 'Jupiter', radius: 0.96, semiMajor: 11.8, basePeriodDays: 4333, distanceAU: '5.20 AU', velocityKmS: '13.1 km/s', primaryHex: '#d97706', secondaryHex: '#fde68a', banded: true, tilt: 0.05 },
  { id: 'saturn', name: 'Saturn', radius: 0.80, semiMajor: 15.5, basePeriodDays: 10759, distanceAU: '9.58 AU', velocityKmS: '9.7 km/s', primaryHex: '#eab308', secondaryHex: '#fef08a', banded: true, hasRings: true, tilt: 0.47 },
  { id: 'uranus', name: 'Uranus', radius: 0.56, semiMajor: 18.8, basePeriodDays: 30687, distanceAU: '19.2 AU', velocityKmS: '6.8 km/s', primaryHex: '#38bdf8', secondaryHex: '#7dd3fc', banded: true, tilt: 1.71 },
  { id: 'neptune', name: 'Neptune', radius: 0.54, semiMajor: 21.8, basePeriodDays: 60190, distanceAU: '30.1 AU', velocityKmS: '5.4 km/s', primaryHex: '#1d4ed8', secondaryHex: '#60a5fa', banded: true, tilt: 0.49 },
];

export function buildSolarSystemScene(
  scene: THREE.Scene,
  _isDark: boolean,
  initialParams: Record<string, any>
): ThreeSceneController {
  const root = new THREE.Group();
  scene.add(root);

  const createdTextures: THREE.Texture[] = [];

  // Subtle starfield particles
  const starCount = 450;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = (i * 2.399963) % (Math.PI * 2);
    const phi = Math.acos(1 - (2 * (i + 0.5)) / starCount);
    const r = 46 + (i % 7) * 2.5;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.22, transparent: true, opacity: 0.75 });
  root.add(new THREE.Points(starGeo, starMat));

  // Sun Core + Halo + Local Point Light
  const sunMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.65,
    roughness: 0.3,
  });
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1.75, 36, 36), sunMat);
  sunMesh.userData = { partId: 'sun' };
  root.add(sunMesh);

  const coronaMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.15, 28, 28),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.16, depthWrite: false })
  );
  root.add(coronaMesh);

  const sunLight = new THREE.PointLight(0xffedd5, 3.2, 65, 0.7);
  root.add(sunLight);

  interface PlanetRuntime {
    def: PlanetDef;
    group: THREE.Group;
    mesh: THREE.Mesh;
    moonPivot?: THREE.Group;
    orbitLine: THREE.LineLoop;
    selectionRing: THREE.Mesh;
    angle: number;
  }

  const runtimes: PlanetRuntime[] = [];
  const clickableMeshes: THREE.Object3D[] = [sunMesh];

  for (let i = 0; i < PLANETS.length; i++) {
    const def = PLANETS[i];
    const tex = createPlanetTexture(def.primaryHex, def.secondaryHex, Boolean(def.banded));
    createdTextures.push(tex);

    const group = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(def.radius, 32, 24),
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.65,
        metalness: 0.05,
      })
    );
    mesh.rotation.z = def.tilt;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { partId: def.id };
    group.add(mesh);
    clickableMeshes.push(mesh);

    if (def.hasRings) {
      const ringTex = createSaturnRingTexture();
      createdTextures.push(ringTex);
      const ringGeo = new THREE.RingGeometry(def.radius * 1.32, def.radius * 2.25, 48);
      ringGeo.rotateX(Math.PI / 2 - 0.35);
      const ringMesh = new THREE.Mesh(
        ringGeo,
        new THREE.MeshStandardMaterial({
          map: ringTex,
          transparent: true,
          side: THREE.DoubleSide,
          roughness: 0.8,
        })
      );
      group.add(ringMesh);
    }

    let moonPivot: THREE.Group | undefined;
    if (def.hasMoon) {
      moonPivot = new THREE.Group();
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 16, 16),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 })
      );
      moon.position.set(0.85, 0.08, 0);
      moonPivot.add(moon);
      group.add(moonPivot);
    }

    const selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(def.radius * 1.45, def.radius * 1.62, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    selectionRing.rotation.x = Math.PI / 2;
    selectionRing.visible = false;
    group.add(selectionRing);

    // Orbit Ellipse LineLoop
    const segs = 128;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s < segs; s++) {
      pts.push(new THREE.Vector3());
    }
    const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const orbitLine = new THREE.LineLoop(
      orbitGeo,
      new THREE.LineBasicMaterial({
        color: def.id === 'earth' ? 0x38bdf8 : 0x64748b,
        transparent: true,
        opacity: def.id === 'earth' ? 0.55 : 0.32,
      })
    );

    root.add(orbitLine, group);
    runtimes.push({
      def,
      group,
      mesh,
      moonPivot,
      orbitLine,
      selectionRing,
      angle: (i * 0.95) % (Math.PI * 2),
    });
  }

  let selectedId = String(initialParams.selectedBody || 'earth');
  let simDays = 0;
  let lastEcc = -1;

  const updateOrbitGeometry = (ecc: number) => {
    if (Math.abs(ecc - lastEcc) < 0.001) return;
    lastEcc = ecc;
    const bFactor = Math.sqrt(Math.max(0.15, 1 - ecc * ecc));
    for (const rt of runtimes) {
      const a = rt.def.semiMajor;
      const b = a * bFactor;
      const c = a * ecc;
      const posAttr = rt.orbitLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      const count = posAttr.count;
      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2;
        posAttr.setXYZ(i, a * Math.cos(theta) - c, 0, b * Math.sin(theta));
      }
      posAttr.needsUpdate = true;
    }
  };

  const syncVisuals = (params: Record<string, any>) => {
    const ecc = Math.min(0.65, Math.max(0, Number(params.eccentricity ?? 0.08)));
    const showOrbits = params.showOrbits !== false;
    selectedId = String(params.selectedBody || selectedId || 'earth');
    updateOrbitGeometry(ecc);

    const bFactor = Math.sqrt(Math.max(0.15, 1 - ecc * ecc));
    for (const rt of runtimes) {
      rt.orbitLine.visible = showOrbits;
      rt.selectionRing.visible = rt.def.id === selectedId;
      const a = rt.def.semiMajor;
      const b = a * bFactor;
      const c = a * ecc;
      rt.group.position.set(a * Math.cos(rt.angle) - c, 0, b * Math.sin(rt.angle));
    }
  };

  syncVisuals(initialParams);

  return {
    setParams(params) {
      syncVisuals(params);
    },
    update(dt, elapsed, params, isPlaying) {
      const speed = Math.max(0.1, Number(params.orbitalSpeed ?? 1.0));
      const ecc = Math.min(0.65, Math.max(0, Number(params.eccentricity ?? 0.08)));
      sunMesh.rotation.y = elapsed * 0.15;

      if (isPlaying) {
        const daysDelta = dt * 45 * speed;
        simDays += daysDelta;
        for (const rt of runtimes) {
          const a = rt.def.semiMajor;
          const r = Math.max(1.8, rt.group.position.length());
          // Kepler 2nd law angular boost near perihelion
          const keplerMultiplier = Math.pow(a / r, 1.5);
          rt.angle += ((Math.PI * 2 * daysDelta) / rt.def.basePeriodDays) * keplerMultiplier;
          rt.mesh.rotation.y += dt * 0.85;
          if (rt.moonPivot) {
            rt.moonPivot.rotation.y += dt * 2.4 * speed;
          }
        }
      }

      syncVisuals({ ...params, eccentricity: ecc });
    },
    handleClick(raycaster) {
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData?.partId;
        if (id) {
          selectedId = id;
          return { selectedPartId: id };
        }
      }
      return null;
    },
    getReadouts(): Interactive3DReadout[] {
      const found = PLANETS.find((p) => p.id === selectedId) || PLANETS[2];
      return [
        { id: 'body', label: 'Focused Body', value: selectedId === 'sun' ? 'Sun (Star)' : found.name, accent: 'cyan' },
        { id: 'dist', label: 'Mean Distance', value: selectedId === 'sun' ? '0.00 AU' : found.distanceAU, accent: 'blue' },
        { id: 'vel', label: 'Orbital Speed', value: selectedId === 'sun' ? 'Center' : found.velocityKmS, accent: 'emerald' },
        { id: 'period', label: 'Orbital Period', value: selectedId === 'sun' ? '—' : `${found.basePeriodDays} days`, accent: 'amber' },
        { id: 'elapsed', label: 'Elapsed Sim Time', value: `${(simDays / 365.25).toFixed(2)} Earth yr`, accent: 'neutral' },
      ];
    },
    reset() {
      simDays = 0;
      runtimes.forEach((rt, idx) => {
        rt.angle = (idx * 0.95) % (Math.PI * 2);
      });
      syncVisuals(initialParams);
    },
    dispose() {
      scene.remove(root);
      disposeObject3D(root);
      createdTextures.forEach((t) => t.dispose());
    },
  };
}
