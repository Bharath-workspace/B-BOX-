import * as THREE from 'three';
import { Interactive3DReadout } from '../../../types';
import {
  ThreeSceneController,
  create3DForceArrow,
  createMetricFloorTexture,
  createWoodCrateTexture,
  disposeObject3D,
} from './sharedTextures';

/* ============================================================================
 * 1. PULLEY & SIMPLE MACHINE 3D SCENE
 * ========================================================================== */
export function buildPulleyMachineScene(
  scene: THREE.Scene,
  isDark: boolean,
  initialParams: Record<string, any>
): ThreeSceneController {
  const root = new THREE.Group();
  scene.add(root);

  const floorTex = createMetricFloorTexture(isDark);
  const woodTex = createWoodCrateTexture();

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 18),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.88, metalness: 0.05 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // Heavy steel overhead gantry A-frame
  const steelMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x475569 : 0x64748b,
    metalness: 0.72,
    roughness: 0.3,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.35,
    roughness: 0.4,
  });

  const postGeo = new THREE.CylinderGeometry(0.14, 0.16, 6.2, 16);
  const leftPost = new THREE.Mesh(postGeo, steelMat);
  leftPost.position.set(-3.2, 3.1, 0);
  leftPost.castShadow = true;
  const rightPost = new THREE.Mesh(postGeo, steelMat);
  rightPost.position.set(3.2, 3.1, 0);
  rightPost.castShadow = true;

  const baseGeo = new THREE.BoxGeometry(1.1, 0.16, 1.8);
  const leftBase = new THREE.Mesh(baseGeo, steelMat);
  leftBase.position.set(-3.2, 0.08, 0);
  const rightBase = new THREE.Mesh(baseGeo, steelMat);
  rightBase.position.set(3.2, 0.08, 0);

  const beam = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 0.36), steelMat);
  beam.position.set(0, 6.1, 0);
  beam.castShadow = true;

  root.add(leftPost, rightPost, leftBase, rightBase, beam);

  // Top & Lower Sheaves container (rebuilt cleanly on pulleyCount change)
  const pulleyGroup = new THREE.Group();
  root.add(pulleyGroup);

  const topWheels: THREE.Mesh[] = [];
  const lowerWheels: THREE.Mesh[] = [];

  // Load crate
  const loadGroup = new THREE.Group();
  const crateMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 1.35, 1.45),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.76, metalness: 0.05 })
  );
  crateMesh.castShadow = true;
  crateMesh.receiveShadow = true;
  loadGroup.add(crateMesh);

  const hookRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 12, 24), accentMat);
  hookRing.position.set(0, 0.8, 0);
  loadGroup.add(hookRing);
  root.add(loadGroup);

  // Dynamic lower pulley block attached above load
  const lowerBlock = new THREE.Group();
  root.add(lowerBlock);

  // Rope segments & Effort Handle
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xe2c792, roughness: 0.85, metalness: 0.05 });
  const ropeSegmentsGroup = new THREE.Group();
  root.add(ropeSegmentsGroup);

  const effortHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.45, 16),
    new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.4, metalness: 0.2 })
  );
  effortHandle.castShadow = true;
  root.add(effortHandle);

  // 3D Force vectors (Vertical Effort & Gravity Load)
  const effortArrow = create3DForceArrow(0x3b82f6);
  effortArrow.group.rotation.z = -Math.PI / 2; // Point downward along pull direction
  root.add(effortArrow.group);

  const loadArrow = create3DForceArrow(0xf59e0b);
  loadArrow.group.rotation.z = -Math.PI / 2;
  root.add(loadArrow.group);

  let currentPulleyCount = Number(initialParams.pulleyCount || 2);
  let loadMass = Number(initialParams.loadMass ?? 40);
  let effortForce = Number(initialParams.effortForce ?? 220);

  // Vertical state
  let crateY = 0.7; // floor resting height (half crate height ~0.68)
  let crateVelY = 0;

  const rebuildSheaves = (count: number) => {
    disposeObject3D(pulleyGroup);
    pulleyGroup.clear();
    disposeObject3D(lowerBlock);
    lowerBlock.clear();
    topWheels.length = 0;
    lowerWheels.length = 0;

    const topCount = count <= 1 ? 1 : Math.ceil(count / 2);
    const botCount = count <= 1 ? 0 : Math.floor(count / 2);

    const sheaveGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.16, 28);
    sheaveGeo.rotateX(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.24, 16);
    hubGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < topCount; i++) {
      const xOff = topCount === 1 ? -0.4 : -0.55 + i * 0.45;
      const wheel = new THREE.Mesh(sheaveGeo, accentMat);
      wheel.position.set(xOff, 5.55, 0);
      wheel.castShadow = true;
      const hub = new THREE.Mesh(hubGeo, steelMat);
      hub.position.copy(wheel.position);
      pulleyGroup.add(wheel, hub);
      topWheels.push(wheel);

      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.22), steelMat);
      bracket.position.set(xOff, 5.82, 0);
      pulleyGroup.add(bracket);
    }

    for (let i = 0; i < botCount; i++) {
      const xOff = botCount === 1 ? -0.4 : -0.55 + i * 0.45;
      const wheel = new THREE.Mesh(sheaveGeo, accentMat);
      wheel.position.set(xOff, 0.45, 0);
      wheel.castShadow = true;
      const hub = new THREE.Mesh(hubGeo, steelMat);
      hub.position.copy(wheel.position);
      lowerBlock.add(wheel, hub);
      lowerWheels.push(wheel);
    }
  };

  const updateRopeGeometry = (topY: number, loadTopY: number, handleY: number) => {
    disposeObject3D(ropeSegmentsGroup);
    ropeSegmentsGroup.clear();

    const addSeg = (p1: THREE.Vector3, p2: THREE.Vector3) => {
      const dist = p1.distanceTo(p2);
      if (dist < 0.05) return;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, dist, 10), ropeMat);
      seg.position.copy(p1).add(p2).multiplyScalar(0.5);
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
      ropeSegmentsGroup.add(seg);
    };

    const loadX = -0.4;
    const pullX = 1.65;

    // Main pull segment from top pulley out to user effort handle
    addSeg(new THREE.Vector3(loadX + 0.35, topY, 0), new THREE.Vector3(pullX, topY - 0.1, 0));
    addSeg(new THREE.Vector3(pullX, topY - 0.1, 0), new THREE.Vector3(pullX, handleY, 0));

    // Supporting vertical strands proportional to Mechanical Advantage
    const strands = Math.max(1, currentPulleyCount);
    for (let s = 0; s < strands; s++) {
      const x = loadX - ((strands - 1) * 0.14) / 2 + s * 0.14;
      addSeg(new THREE.Vector3(x, topY, (s % 2 === 0 ? 0.04 : -0.04)), new THREE.Vector3(x, loadTopY, (s % 2 === 0 ? 0.04 : -0.04)));
    }
  };

  rebuildSheaves(currentPulleyCount);

  const syncVisuals = () => {
    const scale = 0.8 + Math.min(0.45, (loadMass / 120) * 0.4);
    crateMesh.scale.set(scale, scale, scale);
    const halfH = 0.675 * scale;
    const clampedY = Math.max(halfH, Math.min(3.55, crateY));
    crateY = clampedY;

    loadGroup.position.set(-0.4, clampedY, 0);
    lowerBlock.position.set(0, clampedY + halfH + 0.12, 0);

    const pullHeight = Math.max(0.6, Math.min(4.7, 4.4 - (clampedY - halfH)));
    effortHandle.position.set(1.65, pullHeight, 0);

    updateRopeGeometry(5.55, clampedY + halfH + (currentPulleyCount > 1 ? 0.55 : 0.18), pullHeight);

    effortArrow.group.position.set(2.15, pullHeight + 0.1, 0);
    effortArrow.setVector(effortForce, 2.2);

    loadArrow.group.position.set(-1.55, clampedY + 0.4, 0);
    loadArrow.setVector(loadMass * 9.81, 2.5);
  };

  syncVisuals();

  return {
    update(dt, _elapsed, params, isPlaying) {
      const nextCount = Number(params.pulleyCount || currentPulleyCount);
      if (nextCount !== currentPulleyCount) {
        currentPulleyCount = Math.max(1, Math.min(4, nextCount));
        rebuildSheaves(currentPulleyCount);
      }
      loadMass = Number(params.loadMass ?? loadMass);
      effortForce = Number(params.effortForce ?? effortForce);

      const g = 9.81;
      const weightN = loadMass * g;
      const ma = Math.max(1, currentPulleyCount);
      const liftForceN = effortForce * ma * 0.94; // 94% realistic sheave efficiency
      const netVerticalN = liftForceN - weightN;
      const accelY = netVerticalN / Math.max(1, loadMass);

      if (isPlaying) {
        crateVelY += accelY * dt * 0.55;
        crateVelY *= Math.pow(0.86, dt * 60 * 0.05); // slight damping
        crateY += crateVelY * dt;

        const minH = 0.675 * (0.8 + Math.min(0.45, (loadMass / 120) * 0.4));
        if (crateY <= minH) {
          crateY = minH;
          if (crateVelY < 0) crateVelY = 0;
        } else if (crateY >= 3.55) {
          crateY = 3.55;
          if (crateVelY > 0) crateVelY = 0;
        }

        const spinDelta = crateVelY * dt * 2.2;
        topWheels.forEach((w) => (w.rotation.z -= spinDelta));
        lowerWheels.forEach((w) => (w.rotation.z += spinDelta));
      }

      syncVisuals();
    },
    setParams(params) {
      const nextCount = Number(params.pulleyCount || currentPulleyCount);
      if (nextCount !== currentPulleyCount) {
        currentPulleyCount = Math.max(1, Math.min(4, nextCount));
        rebuildSheaves(currentPulleyCount);
      }
      loadMass = Number(params.loadMass ?? loadMass);
      effortForce = Number(params.effortForce ?? effortForce);
      syncVisuals();
    },
    getReadouts(): Interactive3DReadout[] {
      const weightN = loadMass * 9.81;
      const ma = Math.max(1, currentPulleyCount);
      const liftForce = effortForce * ma * 0.94;
      const netForce = liftForce - weightN;
      const accel = netForce / Math.max(1, loadMass);
      const status =
        Math.abs(netForce) < 5
          ? 'Equilibrium'
          : netForce > 0
          ? 'Lifting Payload'
          : 'Lowering / Grounded';
      return [
        { id: 'ma', label: 'Mechanical Advantage', value: `${ma}:1`, unit: 'MA', accent: 'blue' },
        { id: 'load_weight', label: 'Load Weight (mg)', value: weightN.toFixed(1), unit: 'N', accent: 'amber' },
        { id: 'lift_force', label: 'Total Lift Force', value: liftForce.toFixed(1), unit: 'N', accent: 'emerald' },
        { id: 'accel', label: 'Vertical Accel', value: accel.toFixed(2), unit: 'm/s²', accent: netForce >= 0 ? 'cyan' : 'rose' },
        { id: 'height', label: 'Payload Height', value: Math.max(0, crateY - 0.68).toFixed(2), unit: 'm', accent: 'neutral' },
        { id: 'state', label: 'System State', value: status, accent: 'neutral' },
      ];
    },
    reset() {
      crateY = 0.7;
      crateVelY = 0;
      syncVisuals();
    },
    dispose() {
      scene.remove(root);
      disposeObject3D(root);
      floorTex.dispose();
      woodTex.dispose();
    },
  };
}

/* ============================================================================
 * 2. ELECTRIC MOTOR & OHM'S LAW 3D CIRCUIT SCENE
 * ========================================================================== */
export function buildElectricMotorOrCircuitScene(
  scene: THREE.Scene,
  isDark: boolean,
  initialParams: Record<string, any>,
  mode: 'electric_motor' | 'circuit_3d'
): ThreeSceneController {
  const root = new THREE.Group();
  scene.add(root);

  const floorTex = createMetricFloorTexture(isDark);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 18),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.05;
  floor.receiveShadow = true;
  root.add(floor);

  let voltage = Number(initialParams.voltage ?? 12);
  let resistance = Number(initialParams.resistance ?? 6);
  let polarity = Number(initialParams.polarity ?? 1); // +1 or -1
  let showFieldLines = Boolean(initialParams.showFieldLines ?? true);

  // Stator North & South Poles (for motor mode; subtle reference in circuit mode)
  const northPole = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 2.2, 2.4),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.25 })
  );
  northPole.position.set(-2.6, 1.8, 0);
  northPole.castShadow = true;

  const southPole = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 2.2, 2.4),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.25 })
  );
  southPole.position.set(2.6, 1.8, 0);
  southPole.castShadow = true;

  // Magnetic field lines group
  const fieldLinesGroup = new THREE.Group();
  const fieldMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 });
  for (let y = 1.0; y <= 2.6; y += 0.55) {
    for (let z = -0.7; z <= 0.7; z += 0.7) {
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 3.8, 8), fieldMat);
      line.rotation.z = Math.PI / 2;
      line.position.set(0, y, z);
      fieldLinesGroup.add(line);
    }
  }

  // Spinning Copper Armature Coil + Commutator
  const rotorGroup = new THREE.Group();
  rotorGroup.position.set(0, 1.8, 0);

  const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.85 });
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.75 });

  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 16), shaftMat);
  axle.rotation.x = Math.PI / 2;
  rotorGroup.add(axle);

  // Rectangular copper loop
  const armTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.14), copperMat);
  armTop.position.set(0, 0.85, 0);
  const armBot = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.14), copperMat);
  armBot.position.set(0, -0.85, 0);
  const armLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.84, 0.14), copperMat);
  armLeft.position.set(-1.05, 0, 0);
  const armRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.84, 0.14), copperMat);
  armRight.position.set(1.05, 0, 0);
  rotorGroup.add(armTop, armBot, armLeft, armRight);

  // Commutator split rings
  const ring1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.36, 16, 1, false, 0, Math.PI * 0.88),
    copperMat
  );
  ring1.rotation.x = Math.PI / 2;
  ring1.position.set(0, 0, 1.55);
  const ring2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.36, 16, 1, false, Math.PI, Math.PI * 0.88),
    copperMat
  );
  ring2.rotation.x = Math.PI / 2;
  ring2.position.set(0, 0, 1.55);
  rotorGroup.add(ring1, ring2);

  if (mode === 'electric_motor') {
    root.add(northPole, southPole, fieldLinesGroup, rotorGroup);
  }

  // Circuit loop base (battery + resistor/load + copper track + electron flow)
  const circuitGroup = new THREE.Group();
  root.add(circuitGroup);

  const wirePoints = [
    new THREE.Vector3(-2.6, 0.22, 2.8),
    new THREE.Vector3(2.6, 0.22, 2.8),
    new THREE.Vector3(2.6, 0.22, -2.2),
    new THREE.Vector3(-2.6, 0.22, -2.2),
    new THREE.Vector3(-2.6, 0.22, 2.8),
  ];
  const circuitCurve = new THREE.CatmullRomCurve3(wirePoints, true, 'catmullrom', 0.05);
  const wireMesh = new THREE.Mesh(
    new THREE.TubeGeometry(circuitCurve, 64, 0.07, 10, true),
    copperMat
  );
  circuitGroup.add(wireMesh);

  // Battery module on front leg
  const batteryBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.72, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.3 })
  );
  batteryBody.position.set(0, 0.42, 2.8);
  batteryBody.castShadow = true;
  const batteryCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.74, 0.74),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.5 })
  );
  batteryCap.position.set(0.48, 0.42, 2.8);
  circuitGroup.add(batteryBody, batteryCap);

  // Resistor / Load cylinder on back leg (glows gently with dissipated power)
  const resistorMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    emissive: 0xf97316,
    emissiveIntensity: 0.1,
    roughness: 0.45,
    metalness: 0.35,
  });
  const resistorBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.45, 20), resistorMat);
  resistorBody.rotation.z = Math.PI / 2;
  resistorBody.position.set(0, 0.34, -2.2);
  circuitGroup.add(resistorBody);

  // Animated electron flow particles along the closed circuit curve
  const electronCount = 24;
  const electrons: THREE.Mesh[] = [];
  const electronGeo = new THREE.SphereGeometry(0.11, 12, 12);
  const electronMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.75,
  });
  for (let i = 0; i < electronCount; i++) {
    const e = new THREE.Mesh(electronGeo, electronMat);
    circuitGroup.add(e);
    electrons.push(e);
  }

  let flowPhase = 0;

  const updateCircuitVisuals = (dt: number, isPlaying: boolean) => {
    const safeR = Math.max(0.5, resistance);
    const currentA = (voltage / safeR) * polarity;
    const powerW = (voltage * voltage) / safeR;

    fieldLinesGroup.visible = mode === 'electric_motor' && showFieldLines;
    resistorMat.emissiveIntensity = Math.min(1.4, powerW / 60);

    if (isPlaying) {
      flowPhase = (flowPhase + dt * currentA * 0.085) % 1;
      if (flowPhase < 0) flowPhase += 1;

      if (mode === 'electric_motor') {
        const angularSpeed = currentA * 1.45;
        rotorGroup.rotation.z += angularSpeed * dt;
      }
    }

    for (let i = 0; i < electronCount; i++) {
      const t = (flowPhase + i / electronCount) % 1;
      const pos = circuitCurve.getPointAt(t);
      electrons[i].position.copy(pos);
    }
  };

  updateCircuitVisuals(0, false);

  return {
    update(dt, _elapsed, params, isPlaying) {
      voltage = Number(params.voltage ?? voltage);
      resistance = Number(params.resistance ?? resistance);
      polarity = Number(params.polarity ?? polarity);
      showFieldLines = Boolean(params.showFieldLines ?? showFieldLines);
      updateCircuitVisuals(dt, isPlaying);
    },
    setParams(params) {
      voltage = Number(params.voltage ?? voltage);
      resistance = Number(params.resistance ?? resistance);
      polarity = Number(params.polarity ?? polarity);
      showFieldLines = Boolean(params.showFieldLines ?? showFieldLines);
      updateCircuitVisuals(0, false);
    },
    getReadouts(): Interactive3DReadout[] {
      const safeR = Math.max(0.5, resistance);
      const currentA = (voltage / safeR) * polarity;
      const powerW = (voltage * voltage) / safeR;
      const rpm = Math.round(Math.abs(currentA) * 185);
      return [
        { id: 'voltage', label: 'Voltage (V)', value: (voltage * polarity).toFixed(1), unit: 'V', accent: 'amber' },
        { id: 'resistance', label: 'Resistance (R)', value: safeR.toFixed(1), unit: 'Ω', accent: 'neutral' },
        { id: 'current', label: 'Current (I = V/R)', value: currentA.toFixed(2), unit: 'A', accent: 'cyan' },
        { id: 'power', label: 'Power (P = V·I)', value: powerW.toFixed(1), unit: 'W', accent: 'emerald' },
        ...(mode === 'electric_motor'
          ? [{ id: 'rpm', label: 'Armature Speed', value: `${rpm}`, unit: 'RPM', accent: 'blue' as const }]
          : []),
      ];
    },
    reset() {
      flowPhase = 0;
      rotorGroup.rotation.set(0, 0, 0);
      updateCircuitVisuals(0, false);
    },
    dispose() {
      scene.remove(root);
      disposeObject3D(root);
      floorTex.dispose();
    },
  };
}

/* ============================================================================
 * 3. 3D GEOMETRY & MENSURATION EXPLORER
 * ========================================================================== */
export function buildGeometry3DScene(
  scene: THREE.Scene,
  isDark: boolean,
  initialParams: Record<string, any>
): ThreeSceneController {
  const root = new THREE.Group();
  scene.add(root);

  const floorTex = createMetricFloorTexture(isDark);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 18),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  const shapeHolder = new THREE.Group();
  root.add(shapeHolder);

  let shape = String(initialParams.shape || 'cylinder');
  let radius = Number(initialParams.radius ?? 1.5);
  let height = Number(initialParams.height ?? 3.0);
  let wireframe = Boolean(initialParams.wireframe ?? false);
  let autoRotate = Boolean(initialParams.autoRotate ?? true);

  const rebuildShape = () => {
    disposeObject3D(shapeHolder);
    shapeHolder.clear();

    const r = Math.max(0.5, Math.min(3.0, radius));
    const h = Math.max(0.6, Math.min(4.2, height));

    let geo: THREE.BufferGeometry;
    let centerY = h / 2 + 0.1;

    switch (shape) {
      case 'cube':
        geo = new THREE.BoxGeometry(r * 1.6, r * 1.6, r * 1.6);
        centerY = r * 0.8 + 0.1;
        break;
      case 'sphere':
        geo = new THREE.SphereGeometry(r, 36, 28);
        centerY = r + 0.1;
        break;
      case 'cone':
        geo = new THREE.ConeGeometry(r, h, 36);
        break;
      case 'cylinder':
      default:
        geo = new THREE.CylinderGeometry(r, r, h, 36);
        break;
    }

    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x3b82f6,
      roughness: 0.25,
      metalness: 0.15,
      clearcoat: 0.4,
      transparent: true,
      opacity: wireframe ? 0.22 : 0.88,
      wireframe,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, centerY, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    shapeHolder.add(mesh);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: isDark ? 0x93c5fd : 0x1d4ed8, transparent: true, opacity: 0.55 })
    );
    edges.position.copy(mesh.position);
    shapeHolder.add(edges);
  };

  rebuildShape();

  return {
    update(dt, _elapsed, params, isPlaying) {
      const nextShape = String(params.shape || shape);
      const nextR = Number(params.radius ?? radius);
      const nextH = Number(params.height ?? height);
      const nextWire = Boolean(params.wireframe ?? wireframe);
      autoRotate = Boolean(params.autoRotate ?? autoRotate);

      if (nextShape !== shape || nextR !== radius || nextH !== height || nextWire !== wireframe) {
        shape = nextShape;
        radius = nextR;
        height = nextH;
        wireframe = nextWire;
        rebuildShape();
      }

      if (isPlaying && autoRotate) {
        shapeHolder.rotation.y += dt * 0.45;
      }
    },
    setParams(params) {
      shape = String(params.shape || shape);
      radius = Number(params.radius ?? radius);
      height = Number(params.height ?? height);
      wireframe = Boolean(params.wireframe ?? wireframe);
      autoRotate = Boolean(params.autoRotate ?? autoRotate);
      rebuildShape();
    },
    getReadouts(): Interactive3DReadout[] {
      const r = Math.max(0.5, Math.min(3.0, radius));
      const h = Math.max(0.6, Math.min(4.2, height));
      let volume = 0;
      let area = 0;
      if (shape === 'cube') {
        const s = r * 1.6;
        volume = s * s * s;
        area = 6 * s * s;
      } else if (shape === 'sphere') {
        volume = (4 / 3) * Math.PI * r * r * r;
        area = 4 * Math.PI * r * r;
      } else if (shape === 'cone') {
        const slant = Math.sqrt(r * r + h * h);
        volume = (1 / 3) * Math.PI * r * r * h;
        area = Math.PI * r * (r + slant);
      } else {
        volume = Math.PI * r * r * h;
        area = 2 * Math.PI * r * (r + h);
      }
      return [
        { id: 'shape', label: 'Solid Shape', value: shape.charAt(0).toUpperCase() + shape.slice(1), accent: 'blue' },
        { id: 'volume', label: 'Volume (V)', value: volume.toFixed(2), unit: 'u³', accent: 'emerald' },
        { id: 'area', label: 'Surface Area', value: area.toFixed(2), unit: 'u²', accent: 'cyan' },
        { id: 'ratio', label: 'SA / V Ratio', value: (area / Math.max(0.01, volume)).toFixed(2), accent: 'amber' },
      ];
    },
    reset() {
      shapeHolder.rotation.set(0, 0, 0);
      rebuildShape();
    },
    dispose() {
      scene.remove(root);
      disposeObject3D(root);
      floorTex.dispose();
    },
  };
}

/* ============================================================================
 * 4. EUKARYOTIC CELL 3D ORGANELLE CUTAWAY SCENE
 * ========================================================================== */
export function buildCell3DScene(
  scene: THREE.Scene,
  _isDark: boolean,
  initialParams: Record<string, any>
): ThreeSceneController {
  const root = new THREE.Group();
  scene.add(root);

  const cellRig = new THREE.Group();
  root.add(cellRig);

  const interactiveMeshes: THREE.Object3D[] = [];
  let selectedOrganelleId = 'nucleus';
  let cellType = String(initialParams.cellType || 'plant');
  let cutaway = Boolean(initialParams.cutaway ?? true);

  const membraneMat = new THREE.MeshPhysicalMaterial({
    color: 0x34d399,
    roughness: 0.25,
    metalness: 0.05,
    transmission: 0.35,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
  });

  const cellShell = new THREE.Mesh(
    new THREE.SphereGeometry(2.85, 36, 28, 0, Math.PI * 1.45),
    membraneMat
  );
  cellShell.userData.partId = 'cell_membrane';
  cellRig.add(cellShell);
  interactiveMeshes.push(cellShell);

  // Nucleus + Nucleolus
  const nucleus = new THREE.Mesh(
    new THREE.SphereGeometry(0.88, 28, 22),
    new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.35, metalness: 0.1 })
  );
  nucleus.position.set(-0.35, 0.2, 0.15);
  nucleus.userData.partId = 'nucleus';
  cellRig.add(nucleus);
  interactiveMeshes.push(nucleus);

  // Mitochondria (2 capsule-like rods)
  const mitoMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.15 });
  const mitoPositions: [number, number, number][] = [
    [1.35, -0.45, 0.65],
    [-1.45, 0.85, -0.45],
  ];
  const mitoMeshes: THREE.Mesh[] = [];
  mitoPositions.forEach((pos, idx) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.55, 8, 16), mitoMat);
    m.position.set(...pos);
    m.rotation.set(0.4 * idx, 0.8, 1.1);
    m.userData.partId = 'mitochondria';
    cellRig.add(m);
    mitoMeshes.push(m);
    interactiveMeshes.push(m);
  });

  // Chloroplasts (shown in plant mode)
  const chloroGroup = new THREE.Group();
  const chloroMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.3, metalness: 0.1 });
  const chloroPositions: [number, number, number][] = [
    [1.25, 1.05, -0.35],
    [-1.55, -0.75, 0.65],
    [0.55, -1.35, -0.8],
  ];
  chloroPositions.forEach((pos, idx) => {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), chloroMat);
    c.scale.set(1.35, 0.65, 0.85);
    c.position.set(...pos);
    c.rotation.y = idx * 0.9;
    c.userData.partId = 'chloroplast';
    chloroGroup.add(c);
    interactiveMeshes.push(c);
  });
  cellRig.add(chloroGroup);

  // Central Vacuole (plant)
  const vacuole = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 22, 18),
    new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.15, transparent: true, opacity: 0.55 })
  );
  vacuole.scale.set(1.25, 0.9, 1.0);
  vacuole.position.set(0.65, -0.45, -0.2);
  vacuole.userData.partId = 'vacuole';
  cellRig.add(vacuole);
  interactiveMeshes.push(vacuole);

  // Golgi stack
  const golgiGroup = new THREE.Group();
  const golgiMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, metalness: 0.1 });
  for (let i = 0; i < 4; i++) {
    const disc = new THREE.Mesh(new THREE.TorusGeometry(0.32 + i * 0.05, 0.05, 10, 22, Math.PI * 1.15), golgiMat);
    disc.position.set(-0.2, -1.1 + i * 0.14, 0.95);
    disc.rotation.x = Math.PI / 2;
    disc.userData.partId = 'golgi';
    golgiGroup.add(disc);
    interactiveMeshes.push(disc);
  }
  cellRig.add(golgiGroup);

  const syncCellState = () => {
    const isPlant = cellType === 'plant';
    chloroGroup.visible = isPlant;
    vacuole.scale.set(isPlant ? 1.25 : 0.45, isPlant ? 0.9 : 0.45, isPlant ? 1.0 : 0.45);
    membraneMat.color.setHex(isPlant ? 0x22c55e : 0xf43f5e);
    membraneMat.opacity = cutaway ? 0.3 : 0.62;
  };
  syncCellState();

  return {
    update(dt, elapsed, params, isPlaying) {
      const nextType = String(params.cellType || cellType);
      const nextCut = Boolean(params.cutaway ?? cutaway);
      if (nextType !== cellType || nextCut !== cutaway) {
        cellType = nextType;
        cutaway = nextCut;
        syncCellState();
      }
      if (isPlaying) {
        cellRig.rotation.y += dt * 0.28;
        nucleus.scale.setScalar(1 + Math.sin(elapsed * 2.1) * 0.02);
        mitoMeshes.forEach((m, i) => {
          m.position.y += Math.sin(elapsed * 1.8 + i) * 0.0008;
        });
      }
    },
    setParams(params) {
      cellType = String(params.cellType || cellType);
      cutaway = Boolean(params.cutaway ?? cutaway);
      syncCellState();
    },
    handleClick(raycaster) {
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      if (hits.length > 0) {
        const partId = hits[0].object.userData.partId as string | undefined;
        if (partId) {
          selectedOrganelleId = partId;
          return { selectedPartId: partId };
        }
      }
      return null;
    },
    getReadouts(): Interactive3DReadout[] {
      return [
        { id: 'type', label: 'Cell Classification', value: cellType === 'plant' ? 'Plant Eukaryote' : 'Animal Eukaryote', accent: 'emerald' },
        { id: 'selected', label: 'Inspected Organelle', value: selectedOrganelleId.replace('_', ' ').toUpperCase(), accent: 'blue' },
        { id: 'atp', label: 'ATP Pathway', value: 'Oxidative + Glycolysis', accent: 'amber' },
        { id: 'photo', label: 'Photosynthesis', value: cellType === 'plant' ? 'Active (Chloroplasts)' : 'Absent', accent: cellType === 'plant' ? 'emerald' : 'neutral' },
      ];
    },
    reset() {
      cellRig.rotation.set(0, 0, 0);
      selectedOrganelleId = 'nucleus';
      syncCellState();
    },
    dispose() {
      scene.remove(root);
      disposeObject3D(root);
    },
  };
}
