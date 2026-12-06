import * as THREE from 'three';
import { Interactive3DMoleculeData, Interactive3DReadout } from '../../../types';
import { ThreeSceneController, disposeObject3D } from './sharedTextures';

export const PRESET_MOLECULES: Record<string, Interactive3DMoleculeData> = {
  water: {
    id: 'water',
    formula: 'H₂O',
    name: 'Water',
    geometry: 'Bent (V-shaped)',
    bondAngle: '104.5°',
    molarMass: '18.015 g/mol',
    atoms: [
      { element: 'O', color: '#ef4444', radius: 0.56, x: 0, y: 0.25, z: 0, label: 'Oxygen' },
      { element: 'H', color: '#f8fafc', radius: 0.34, x: -0.96, y: -0.49, z: 0, label: 'Hydrogen 1' },
      { element: 'H', color: '#f8fafc', radius: 0.34, x: 0.96, y: -0.49, z: 0, label: 'Hydrogen 2' },
    ],
    bonds: [
      { from: 0, to: 1, order: 1 },
      { from: 0, to: 2, order: 1 },
    ],
  },
  co2: {
    id: 'co2',
    formula: 'CO₂',
    name: 'Carbon Dioxide',
    geometry: 'Linear',
    bondAngle: '180.0°',
    molarMass: '44.01 g/mol',
    atoms: [
      { element: 'C', color: '#475569', radius: 0.58, x: 0, y: 0, z: 0, label: 'Carbon' },
      { element: 'O', color: '#ef4444', radius: 0.54, x: -1.45, y: 0, z: 0, label: 'Oxygen 1' },
      { element: 'O', color: '#ef4444', radius: 0.54, x: 1.45, y: 0, z: 0, label: 'Oxygen 2' },
    ],
    bonds: [
      { from: 0, to: 1, order: 2 },
      { from: 0, to: 2, order: 2 },
    ],
  },
  methane: {
    id: 'methane',
    formula: 'CH₄',
    name: 'Methane',
    geometry: 'Tetrahedral',
    bondAngle: '109.5°',
    molarMass: '16.04 g/mol',
    atoms: [
      { element: 'C', color: '#475569', radius: 0.58, x: 0, y: 0, z: 0, label: 'Central Carbon' },
      { element: 'H', color: '#f8fafc', radius: 0.34, x: 0, y: 1.32, z: 0, label: 'Hydrogen 1' },
      { element: 'H', color: '#f8fafc', radius: 0.34, x: 1.24, y: -0.44, z: 0, label: 'Hydrogen 2' },
      { element: 'H', color: '#f8fafc', radius: 0.34, x: -0.62, y: -0.44, z: 1.07, label: 'Hydrogen 3' },
      { element: 'H', color: '#f8fafc', radius: 0.34, x: -0.62, y: -0.44, z: -1.07, label: 'Hydrogen 4' },
    ],
    bonds: [
      { from: 0, to: 1, order: 1 },
      { from: 0, to: 2, order: 1 },
      { from: 0, to: 3, order: 1 },
      { from: 0, to: 4, order: 1 },
    ],
  },
  ethanol: {
    id: 'ethanol',
    formula: 'C₂H₅OH',
    name: 'Ethanol',
    geometry: 'Tetrahedral Carbon Chain',
    bondAngle: '109.5° / 104.5°',
    molarMass: '46.07 g/mol',
    atoms: [
      { element: 'C', color: '#475569', radius: 0.56, x: -0.85, y: 0, z: 0, label: 'Methyl Carbon' },
      { element: 'C', color: '#475569', radius: 0.56, x: 0.55, y: 0.38, z: 0, label: 'Methylene Carbon' },
      { element: 'O', color: '#ef4444', radius: 0.52, x: 1.52, y: -0.62, z: 0.15, label: 'Hydroxyl Oxygen' },
      { element: 'H', color: '#f8fafc', radius: 0.32, x: -1.25, y: -0.58, z: 0.78, label: 'H' },
      { element: 'H', color: '#f8fafc', radius: 0.32, x: -1.25, y: -0.58, z: -0.78, label: 'H' },
      { element: 'H', color: '#f8fafc', radius: 0.32, x: -1.22, y: 1.02, z: 0, label: 'H' },
      { element: 'H', color: '#f8fafc', radius: 0.32, x: 0.72, y: 1.0, z: 0.85, label: 'H' },
      { element: 'H', color: '#f8fafc', radius: 0.32, x: 0.72, y: 1.0, z: -0.85, label: 'H' },
      { element: 'H', color: '#f8fafc', radius: 0.32, x: 2.32, y: -0.32, z: -0.25, label: 'Hydroxyl H' },
    ],
    bonds: [
      { from: 0, to: 1, order: 1 },
      { from: 1, to: 2, order: 1 },
      { from: 0, to: 3, order: 1 },
      { from: 0, to: 4, order: 1 },
      { from: 0, to: 5, order: 1 },
      { from: 1, to: 6, order: 1 },
      { from: 1, to: 7, order: 1 },
      { from: 2, to: 8, order: 1 },
    ],
  },
  benzene: {
    id: 'benzene',
    formula: 'C₆H₆',
    name: 'Benzene Ring',
    geometry: 'Planar Aromatic Hexagon',
    bondAngle: '120.0°',
    molarMass: '78.11 g/mol',
    atoms: [
      ...Array.from({ length: 6 }, (_, i) => {
        const a = (i * Math.PI) / 3;
        return {
          element: 'C',
          color: '#475569',
          radius: 0.52,
          x: Math.cos(a) * 1.45,
          y: 0,
          z: Math.sin(a) * 1.45,
          label: `Carbon ${i + 1}`,
        };
      }),
      ...Array.from({ length: 6 }, (_, i) => {
        const a = (i * Math.PI) / 3;
        return {
          element: 'H',
          color: '#f8fafc',
          radius: 0.32,
          x: Math.cos(a) * 2.52,
          y: 0,
          z: Math.sin(a) * 2.52,
          label: `Hydrogen ${i + 1}`,
        };
      }),
    ],
    bonds: [
      { from: 0, to: 1, order: 2 },
      { from: 1, to: 2, order: 1 },
      { from: 2, to: 3, order: 2 },
      { from: 3, to: 4, order: 1 },
      { from: 4, to: 5, order: 2 },
      { from: 5, to: 0, order: 1 },
      { from: 0, to: 6, order: 1 },
      { from: 1, to: 7, order: 1 },
      { from: 2, to: 8, order: 1 },
      { from: 3, to: 9, order: 1 },
      { from: 4, to: 10, order: 1 },
      { from: 5, to: 11, order: 1 },
    ],
  },
};

export function buildMoleculeScene(
  scene: THREE.Scene,
  _isDark: boolean,
  initialParams: Record<string, any>,
  customMolecule?: Interactive3DMoleculeData
): ThreeSceneController {
  const root = new THREE.Group();
  scene.add(root);

  const moleculeRig = new THREE.Group();
  root.add(moleculeRig);

  let currentMolKey = String(initialParams.moleculeId || (customMolecule ? 'custom' : 'water'));
  let activeMolecule: Interactive3DMoleculeData =
    customMolecule && customMolecule.atoms?.length > 0
      ? customMolecule
      : PRESET_MOLECULES[currentMolKey] || PRESET_MOLECULES.water;

  let atomMeshes: THREE.Mesh[] = [];
  let bondMeshes: THREE.Mesh[] = [];
  let selectedAtomIdx = 0;

  const upVec = new THREE.Vector3(0, 1, 0);
  const dirVec = new THREE.Vector3();
  const midVec = new THREE.Vector3();
  const orthoVec = new THREE.Vector3();

  const rebuildMoleculeMeshes = (mol: Interactive3DMoleculeData, spaceFillScale: number) => {
    disposeObject3D(moleculeRig);
    moleculeRig.clear();
    atomMeshes = [];
    bondMeshes = [];

    const bondMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.45,
      roughness: 0.35,
    });

    mol.atoms.forEach((atom, idx) => {
      const mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(atom.color || '#38bdf8'),
        roughness: 0.25,
        metalness: 0.1,
        clearcoat: 0.5,
      });
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(0.18, atom.radius * spaceFillScale), 28, 24),
        mat
      );
      mesh.position.set(atom.x, atom.y, atom.z);
      mesh.castShadow = true;
      mesh.userData = { atomIdx: idx, element: atom.element };
      moleculeRig.add(mesh);
      atomMeshes.push(mesh);
    });

    mol.bonds.forEach((bond) => {
      const a = mol.atoms[bond.from];
      const b = mol.atoms[bond.to];
      if (!a || !b) return;
      const p1 = new THREE.Vector3(a.x, a.y, a.z);
      const p2 = new THREE.Vector3(b.x, b.y, b.z);
      dirVec.subVectors(p2, p1);
      const dist = dirVec.length();
      if (dist < 0.01) return;
      dirVec.normalize();
      midVec.addVectors(p1, p2).multiplyScalar(0.5);

      const order = bond.order || 1;
      const offsets = order === 2 ? [-0.09, 0.09] : order === 3 ? [-0.12, 0, 0.12] : [0];
      orthoVec.set(0, 0, 1);
      if (Math.abs(dirVec.dot(orthoVec)) > 0.9) orthoVec.set(1, 0, 0);
      orthoVec.crossVectors(dirVec, orthoVec).normalize();

      for (const off of offsets) {
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(order > 1 ? 0.06 : 0.09, order > 1 ? 0.06 : 0.09, dist, 14),
          bondMat
        );
        cyl.position.copy(midVec).addScaledVector(orthoVec, off);
        cyl.quaternion.setFromUnitVectors(upVec, dirVec);
        cyl.castShadow = true;
        moleculeRig.add(cyl);
        bondMeshes.push(cyl);
      }
    });

    selectedAtomIdx = Math.min(selectedAtomIdx, Math.max(0, atomMeshes.length - 1));
    highlightSelectedAtom();
  };

  const highlightSelectedAtom = () => {
    atomMeshes.forEach((mesh, idx) => {
      const mat = mesh.material as THREE.MeshPhysicalMaterial;
      if (idx === selectedAtomIdx) {
        mat.emissive.setHex(0x38bdf8);
        mat.emissiveIntensity = 0.28;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    });
  };

  let lastSpaceFill = Number(initialParams.spaceFill ?? 1.0);
  rebuildMoleculeMeshes(activeMolecule, lastSpaceFill);

  return {
    setParams(params) {
      const nextKey = String(params.moleculeId || currentMolKey);
      const nextSpaceFill = Number(params.spaceFill ?? 1.0);
      const nextMol =
        nextKey === 'custom' && customMolecule
          ? customMolecule
          : PRESET_MOLECULES[nextKey] || activeMolecule;

      if (nextKey !== currentMolKey || Math.abs(nextSpaceFill - lastSpaceFill) > 0.02) {
        currentMolKey = nextKey;
        lastSpaceFill = nextSpaceFill;
        activeMolecule = nextMol;
        rebuildMoleculeMeshes(activeMolecule, lastSpaceFill);
      }
    },
    update(dt, _elapsed, params, isPlaying) {
      const autoRotate = params.autoRotate !== false;
      const rotSpeed = Number(params.rotationSpeed ?? 0.55);
      if (isPlaying && autoRotate) {
        moleculeRig.rotation.y += dt * rotSpeed;
        moleculeRig.rotation.x = Math.sin(moleculeRig.rotation.y * 0.5) * 0.16;
      }
    },
    handleClick(raycaster) {
      const hits = raycaster.intersectObjects(atomMeshes, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData?.atomIdx;
        if (typeof idx === 'number') {
          selectedAtomIdx = idx;
          highlightSelectedAtom();
          return { selectedPartId: `atom_${idx}` };
        }
      }
      return null;
    },
    getReadouts(): Interactive3DReadout[] {
      const atom = activeMolecule.atoms[selectedAtomIdx];
      return [
        { id: 'formula', label: 'Molecule', value: `${activeMolecule.name} (${activeMolecule.formula})`, accent: 'cyan' },
        { id: 'geom', label: 'Molecular Geometry', value: activeMolecule.geometry, accent: 'blue' },
        { id: 'angle', label: 'Bond Angle', value: activeMolecule.bondAngle || 'VSEPR', accent: 'emerald' },
        { id: 'mass', label: 'Molar Mass', value: activeMolecule.molarMass || `${activeMolecule.atoms.length} atoms`, accent: 'neutral' },
        {
          id: 'atom',
          label: 'Selected Atom',
          value: atom ? `${atom.label || atom.element} (${atom.element})` : 'None',
          accent: 'amber',
        },
      ];
    },
    reset() {
      moleculeRig.rotation.set(0, 0, 0);
      selectedAtomIdx = 0;
      highlightSelectedAtom();
    },
    dispose() {
      scene.remove(root);
      disposeObject3D(root);
    },
  };
}
