import * as THREE from 'three';
import { Interactive3DReadout } from '../../../types';
import { ThreeSceneController, disposeObject3D } from './sharedTextures';

export function buildHumanHeartScene(
  scene: THREE.Scene,
  _isDark: boolean,
  initialParams: Record<string, any>
): ThreeSceneController {
  const root = new THREE.Group();
  root.position.set(0, 0.15, 0);
  scene.add(root);

  const heartRig = new THREE.Group();
  root.add(heartRig);

  // Materials separated cleanly by oxygenated vs deoxygenated vessels
  const leftChamberMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: 0.25,
    transparent: true,
    opacity: 0.96,
  });

  const rightChamberMat = new THREE.MeshPhysicalMaterial({
    color: 0x2563eb,
    roughness: 0.38,
    metalness: 0.04,
    clearcoat: 0.25,
    transparent: true,
    opacity: 0.96,
  });

  const aortaMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.35,
    metalness: 0.08,
    transparent: true,
    opacity: 0.95,
  });

  const pulmonaryMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    roughness: 0.35,
    metalness: 0.08,
    transparent: true,
    opacity: 0.95,
  });

  const clickableParts: THREE.Object3D[] = [];

  // Ventricles Group (for systolic contraction pulse)
  const ventriclesGroup = new THREE.Group();
  heartRig.add(ventriclesGroup);

  // Right Ventricle (anterior-right, deoxygenated)
  const rvGeo = new THREE.SphereGeometry(0.82, 28, 24);
  rvGeo.scale(0.88, 1.32, 0.78);
  const rvMesh = new THREE.Mesh(rvGeo, rightChamberMat);
  rvMesh.position.set(-0.46, -0.45, 0.14);
  rvMesh.rotation.z = 0.24;
  rvMesh.castShadow = true;
  rvMesh.userData = { partId: 'right_ventricle' };
  ventriclesGroup.add(rvMesh);
  clickableParts.push(rvMesh);

  // Left Ventricle (thick muscular apex angled left-downward, oxygenated)
  const lvGeo = new THREE.SphereGeometry(0.92, 32, 28);
  lvGeo.scale(0.88, 1.48, 0.86);
  const lvMesh = new THREE.Mesh(lvGeo, leftChamberMat);
  lvMesh.position.set(0.44, -0.58, 0);
  lvMesh.rotation.z = -0.28;
  lvMesh.castShadow = true;
  lvMesh.userData = { partId: 'left_ventricle' };
  ventriclesGroup.add(lvMesh);
  clickableParts.push(lvMesh);

  // Atria Group (contracts slightly before ventricles)
  const atriaGroup = new THREE.Group();
  heartRig.add(atriaGroup);

  // Right Atrium
  const raMesh = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 20), rightChamberMat);
  raMesh.position.set(-0.78, 0.65, -0.05);
  raMesh.scale.set(0.92, 0.95, 0.88);
  raMesh.castShadow = true;
  raMesh.userData = { partId: 'right_atrium' };
  atriaGroup.add(raMesh);
  clickableParts.push(raMesh);

  // Left Atrium
  const laMesh = new THREE.Mesh(new THREE.SphereGeometry(0.60, 24, 20), leftChamberMat);
  laMesh.position.set(0.72, 0.72, -0.18);
  laMesh.scale.set(0.95, 0.88, 0.86);
  laMesh.castShadow = true;
  laMesh.userData = { partId: 'left_atrium' };
  atriaGroup.add(laMesh);
  clickableParts.push(laMesh);

  // Ascending Aorta & Arch
  const aortaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.28, 0.32, 0.05),
    new THREE.Vector3(0.32, 1.25, 0.1),
    new THREE.Vector3(0.05, 1.72, -0.05),
    new THREE.Vector3(-0.35, 1.55, -0.35),
    new THREE.Vector3(-0.38, 0.4, -0.65),
  ]);
  const aortaMesh = new THREE.Mesh(new THREE.TubeGeometry(aortaCurve, 40, 0.24, 16, false), aortaMat);
  aortaMesh.castShadow = true;
  aortaMesh.userData = { partId: 'aorta' };
  heartRig.add(aortaMesh);
  clickableParts.push(aortaMesh);

  // Pulmonary Artery Trunk
  const pulmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.35, 0.25, 0.34),
    new THREE.Vector3(-0.18, 0.98, 0.36),
    new THREE.Vector3(0.45, 1.18, 0.12),
  ]);
  const pulmMesh = new THREE.Mesh(new THREE.TubeGeometry(pulmCurve, 28, 0.20, 14, false), pulmonaryMat);
  pulmMesh.castShadow = true;
  pulmMesh.userData = { partId: 'pulmonary_artery' };
  heartRig.add(pulmMesh);
  clickableParts.push(pulmMesh);

  // Superior Vena Cava
  const svcCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.92, 1.85, -0.1),
    new THREE.Vector3(-0.85, 0.88, -0.08),
  ]);
  const svcMesh = new THREE.Mesh(new THREE.TubeGeometry(svcCurve, 16, 0.18, 14, false), pulmonaryMat);
  svcMesh.userData = { partId: 'vena_cava' };
  heartRig.add(svcMesh);
  clickableParts.push(svcMesh);

  // Blood Flow Particles (Deoxygenated Blue Path + Oxygenated Red Path)
  const deoxPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.9, 1.75, -0.08),
    new THREE.Vector3(-0.78, 0.65, -0.02),
    new THREE.Vector3(-0.46, -0.45, 0.18),
    new THREE.Vector3(-0.22, 0.92, 0.36),
    new THREE.Vector3(0.45, 1.18, 0.12),
  ]);
  const oxPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.95, 0.95, -0.35),
    new THREE.Vector3(0.72, 0.72, -0.15),
    new THREE.Vector3(0.44, -0.58, 0.04),
    new THREE.Vector3(0.28, 1.12, 0.1),
    new THREE.Vector3(-0.18, 1.68, -0.18),
  ]);

  const flowGroup = new THREE.Group();
  heartRig.add(flowGroup);

  const particleGeo = new THREE.SphereGeometry(0.075, 10, 10);
  const deoxMat = new THREE.MeshBasicMaterial({ color: 0x60a5fa });
  const oxMat = new THREE.MeshBasicMaterial({ color: 0xfca5a5 });
  const deoxParticles: THREE.Mesh[] = [];
  const oxParticles: THREE.Mesh[] = [];

  for (let i = 0; i < 10; i++) {
    const dp = new THREE.Mesh(particleGeo, deoxMat);
    const op = new THREE.Mesh(particleGeo, oxMat);
    flowGroup.add(dp, op);
    deoxParticles.push(dp);
    oxParticles.push(op);
  }

  let selectedPart = String(initialParams.selectedPart || 'left_ventricle');
  let beatCycle = 0;
  let currentBpm = Number(initialParams.heartRate ?? 72);

  const applyHighlightAndStyle = (params: Record<string, any>) => {
    const cutaway = Boolean(params.xrayCutaway);
    const showFlow = params.showBloodFlow !== false;
    selectedPart = String(params.selectedPart || selectedPart);

    const chamberOpacity = cutaway ? 0.42 : 0.96;
    leftChamberMat.opacity = chamberOpacity;
    rightChamberMat.opacity = chamberOpacity;
    aortaMat.opacity = cutaway ? 0.55 : 0.95;
    pulmonaryMat.opacity = cutaway ? 0.55 : 0.95;
    flowGroup.visible = showFlow;

    // Emphasize selected structure subtly with emissive glow
    for (const obj of clickableParts) {
      const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (!m) continue;
      if (obj.userData?.partId === selectedPart) {
        m.emissive.setHex(0x38bdf8);
        m.emissiveIntensity = 0.35;
      } else {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }
  };

  applyHighlightAndStyle(initialParams);

  const PART_LABELS: Record<string, string> = {
    right_atrium: 'Right Atrium',
    right_ventricle: 'Right Ventricle',
    pulmonary_artery: 'Pulmonary Artery',
    left_atrium: 'Left Atrium',
    left_ventricle: 'Left Ventricle',
    aorta: 'Aorta',
    vena_cava: 'Superior Vena Cava',
  };

  return {
    setParams(params) {
      currentBpm = Math.max(40, Math.min(180, Number(params.heartRate ?? currentBpm)));
      applyHighlightAndStyle(params);
    },
    update(dt, _elapsed, params, isPlaying) {
      currentBpm = Math.max(40, Math.min(180, Number(params.heartRate ?? 72)));
      applyHighlightAndStyle(params);

      if (isPlaying) {
        const beatsPerSec = currentBpm / 60;
        beatCycle = (beatCycle + dt * beatsPerSec) % 1;
        heartRig.rotation.y += dt * 0.14;

        // Atrial systole peaks around cycle 0.12; Ventricular systole peaks around 0.32
        const atrialPulse = Math.exp(-Math.pow((beatCycle - 0.14) / 0.08, 2));
        const ventPulse = Math.exp(-Math.pow((beatCycle - 0.34) / 0.10, 2));

        atriaGroup.scale.setScalar(1 - atrialPulse * 0.09);
        ventriclesGroup.scale.setScalar(1 - ventPulse * 0.11);
      }

      // Advance circulatory blood particles along CatmullRomCurves
      for (let i = 0; i < deoxParticles.length; i++) {
        const t = (beatCycle * 0.65 + i / deoxParticles.length) % 1;
        deoxPath.getPointAt(t, deoxParticles[i].position);
        oxPath.getPointAt(t, oxParticles[i].position);
      }
    },
    handleClick(raycaster) {
      const hits = raycaster.intersectObjects(clickableParts, false);
      if (hits.length > 0) {
        const pid = hits[0].object.userData?.partId;
        if (pid) {
          selectedPart = pid;
          return { selectedPartId: pid };
        }
      }
      return null;
    },
    getReadouts(): Interactive3DReadout[] {
      const cardiacOutputLMin = ((currentBpm * 70) / 1000).toFixed(2);
      const isOxygenated = selectedPart === 'left_atrium' || selectedPart === 'left_ventricle' || selectedPart === 'aorta';
      return [
        { id: 'hr', label: 'Heart Rate', value: `${currentBpm.toFixed(0)}`, unit: 'BPM', accent: 'rose' },
        { id: 'co', label: 'Est. Cardiac Output', value: cardiacOutputLMin, unit: 'L/min', accent: 'blue' },
        { id: 'part', label: 'Selected Structure', value: PART_LABELS[selectedPart] || 'Left Ventricle', accent: 'cyan' },
        { id: 'blood', label: 'Blood Oxygenation', value: isOxygenated ? 'Oxygenated (O₂-rich)' : 'Deoxygenated (CO₂-rich)', accent: isOxygenated ? 'rose' : 'blue' },
      ];
    },
    reset() {
      beatCycle = 0;
      heartRig.rotation.set(0, 0, 0);
      atriaGroup.scale.setScalar(1);
      ventriclesGroup.scale.setScalar(1);
    },
    dispose() {
      scene.remove(root);
      disposeObject3D(root);
    },
  };
}
