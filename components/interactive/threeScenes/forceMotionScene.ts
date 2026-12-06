import * as THREE from 'three';
import { Interactive3DReadout } from '../../../types';
import {
  ThreeSceneController,
  create3DForceArrow,
  createMetricFloorTexture,
  createWoodCrateTexture,
  disposeObject3D,
} from './sharedTextures';

export interface ForceMotionState {
  position: number; // meters (-12 .. +12)
  velocity: number; // m/s
  acceleration: number; // m/s^2
  appliedForce: number; // N (signed: + right, - left)
  effectiveOpposingForce: number; // N (signed, opposes push/motion)
  netForce: number; // N (signed)
  mass: number; // kg
  frictionEnabled: boolean;
  opposingSetting: number; // N (magnitude)
}

/**
 * Pure deterministic Newton's 2nd Law physics step (also unit-tested).
 */
export function computeForceMotionStep(
  state: ForceMotionState,
  appliedForce: number,
  mass: number,
  opposingSetting: number,
  frictionEnabled: boolean,
  dt: number
): ForceMotionState {
  const safeMass = Math.max(5, Number.isFinite(mass) ? mass : 50);
  const safeApplied = Number.isFinite(appliedForce) ? appliedForce : 0;
  const safeOpposingMag = Math.max(0, Number.isFinite(opposingSetting) ? opposingSetting : 0);
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);

  let effectiveOpposing = 0;

  if (frictionEnabled && safeOpposingMag > 0) {
    if (Math.abs(state.velocity) > 0.03) {
      // Kinetic opposing/friction force always opposes current direction of motion
      effectiveOpposing = -Math.sign(state.velocity) * safeOpposingMag;
    } else if (Math.abs(safeApplied) > 0.5) {
      // Static friction balances applied force up to threshold
      if (Math.abs(safeApplied) <= safeOpposingMag) {
        effectiveOpposing = -safeApplied;
      } else {
        effectiveOpposing = -Math.sign(safeApplied) * safeOpposingMag;
      }
    }
  }

  let netForce = safeApplied + effectiveOpposing;
  if (Math.abs(netForce) < 0.01) netForce = 0;

  let acceleration = netForce / safeMass;
  let nextVelocity = state.velocity + acceleration * clampedDt;

  // Prevent friction from reversing velocity when slowing down to a stop without applied push
  if (
    frictionEnabled &&
    Math.abs(safeApplied) <= safeOpposingMag &&
    state.velocity !== 0 &&
    Math.sign(nextVelocity) !== Math.sign(state.velocity)
  ) {
    nextVelocity = 0;
    if (Math.abs(safeApplied) <= safeOpposingMag) {
      effectiveOpposing = -safeApplied;
      netForce = 0;
      acceleration = 0;
    }
  }

  let nextPos = state.position + nextVelocity * clampedDt;

  // Track boundaries (-12m to +12m)
  const limit = 12.0;
  if (nextPos >= limit) {
    nextPos = limit;
    if (nextVelocity > 0) nextVelocity = 0;
  } else if (nextPos <= -limit) {
    nextPos = -limit;
    if (nextVelocity < 0) nextVelocity = 0;
  }

  return {
    position: nextPos,
    velocity: nextVelocity,
    acceleration,
    appliedForce: safeApplied,
    effectiveOpposingForce: effectiveOpposing,
    netForce,
    mass: safeMass,
    frictionEnabled,
    opposingSetting: safeOpposingMag,
  };
}

export function buildForceMotionScene(
  scene: THREE.Scene,
  isDark: boolean,
  initialParams: Record<string, any>
): ThreeSceneController {
  const root = new THREE.Group();
  scene.add(root);

  const floorTex = createMetricFloorTexture(isDark);
  const woodTex = createWoodCrateTexture();

  // Calibrated Studio Ground Plane
  const floorGeo = new THREE.PlaneGeometry(42, 24);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.85,
    metalness: 0.05,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // Calibrated Aluminum Track Rails + Distance Ticks
  const railMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x334155 : 0x94a3b8,
    metalness: 0.65,
    roughness: 0.35,
  });
  const railGeo = new THREE.BoxGeometry(27, 0.06, 0.1);
  const railFront = new THREE.Mesh(railGeo, railMat);
  railFront.position.set(0, 0.03, 1.35);
  railFront.receiveShadow = true;
  const railBack = new THREE.Mesh(railGeo, railMat);
  railBack.position.set(0, 0.03, -1.35);
  railBack.receiveShadow = true;
  root.add(railFront, railBack);

  // Bumper stops at -13.3 and +13.3
  const bumperMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    roughness: 0.4,
    metalness: 0.25,
  });
  const bumperGeo = new THREE.BoxGeometry(0.28, 0.55, 2.9);
  const bumperLeft = new THREE.Mesh(bumperGeo, bumperMat);
  bumperLeft.position.set(-13.4, 0.275, 0);
  bumperLeft.castShadow = true;
  const bumperRight = new THREE.Mesh(bumperGeo, bumperMat);
  bumperRight.position.set(13.4, 0.275, 0);
  bumperRight.castShadow = true;
  root.add(bumperLeft, bumperRight);

  // Meter Tick Marks along Track
  const tickMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x38bdf8 : 0x2563eb,
    emissive: isDark ? 0x0284c7 : 0x1d4ed8,
    emissiveIntensity: 0.25,
    roughness: 0.5,
  });
  const tickGeo = new THREE.BoxGeometry(0.06, 0.02, 0.45);
  for (let m = -12; m <= 12; m += 2) {
    const tick = new THREE.Mesh(tickGeo, tickMat);
    tick.position.set(m, 0.015, 1.65);
    root.add(tick);
  }

  // Dynamic Assembly that translates along X
  const movingAssembly = new THREE.Group();
  root.add(movingAssembly);

  // Wooden Mass Crate + Corner Brackets + Stackable Iron Weights
  const crateGroup = new THREE.Group();
  movingAssembly.add(crateGroup);

  const crateMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.72,
    metalness: 0.08,
  });
  const crateMesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), crateMat);
  crateMesh.castShadow = true;
  crateMesh.receiveShadow = true;
  crateGroup.add(crateMesh);

  // Iron Weight Plates mounted on top for heavy mass visual feedback
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.28,
  });
  const weightPlates: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.45 - i * 0.06, 0.48 - i * 0.06, 0.14, 24), ironMat);
    plate.castShadow = true;
    plate.position.set(0, 0.82 + i * 0.14, 0);
    crateGroup.add(plate);
    weightPlates.push(plate);
  }

  // Articulated 3D Stick-Figure Pusher
  const pusherRoot = new THREE.Group();
  movingAssembly.add(pusherRoot);

  const figureMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.35,
    metalness: 0.2,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.3,
    metalness: 0.3,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.6,
    metalness: 0.2,
  });

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.95, 0);
  pusherRoot.add(torsoPivot);

  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 16), jointMat);
  torsoPivot.add(pelvis);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.72, 16), figureMat);
  torso.position.set(0, 0.38, 0);
  torso.castShadow = true;
  torsoPivot.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 20), figureMat);
  head.position.set(0, 0.94, 0);
  head.castShadow = true;
  torsoPivot.add(head);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.08, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.6 })
  );
  visor.position.set(0.14, 0.95, 0);
  torsoPivot.add(visor);

  // Left & Right Arms (reaching toward +X in pusher local coords)
  const makeArm = (zOffset: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0, 0.66, zOffset);
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.44, 12), figureMat);
    upperArm.rotation.z = -Math.PI / 2;
    upperArm.position.set(0.22, 0, 0);
    upperArm.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), jointMat);
    hand.position.set(0.46, 0, 0);
    shoulder.add(upperArm, hand);
    return shoulder;
  };
  const armLeft = makeArm(-0.2);
  const armRight = makeArm(0.2);
  torsoPivot.add(armLeft, armRight);

  // Left & Right Legs (with hip stride pivots)
  const makeLeg = (zOffset: number) => {
    const hip = new THREE.Group();
    hip.position.set(0, 0.95, zOffset);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.88, 12), figureMat);
    leg.position.set(0, -0.44, 0);
    leg.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.14), shoeMat);
    foot.position.set(0.05, -0.89, 0);
    foot.castShadow = true;
    hip.add(leg, foot);
    return hip;
  };
  const legLeft = makeLeg(-0.14);
  const legRight = makeLeg(0.14);
  pusherRoot.add(legLeft, legRight);

  // 3D Vector Force Arrows
  const appliedArrow = create3DForceArrow(0x3b82f6); // Blue: Applied Force
  const opposingArrow = create3DForceArrow(0xf59e0b); // Amber: Opposing / Friction Force
  const netArrow = create3DForceArrow(0x10b981); // Emerald/Rose: Net Force

  movingAssembly.add(appliedArrow.group, opposingArrow.group, netArrow.group);

  let state: ForceMotionState = {
    position: 0,
    velocity: 0,
    acceleration: 0,
    appliedForce: Number(initialParams.appliedForce ?? 150),
    effectiveOpposingForce: 0,
    netForce: 0,
    mass: Number(initialParams.mass ?? 50),
    frictionEnabled: initialParams.frictionEnabled !== false,
    opposingSetting: Number(initialParams.opposingForce ?? 60),
  };

  let stridePhase = 0;

  const syncVisuals = (currentParams: Record<string, any>) => {
    const mass = Math.max(10, Number(currentParams.mass ?? state.mass));
    const applied = Number(currentParams.appliedForce ?? state.appliedForce);
    const opposingMag = Math.max(0, Number(currentParams.opposingForce ?? state.opposingSetting));
    const frictionOn = currentParams.frictionEnabled !== false;

    state.mass = mass;
    state.appliedForce = applied;
    state.opposingSetting = opposingMag;
    state.frictionEnabled = frictionOn;

    // Crate scales gracefully from 0.82 (20kg) to 1.48 (200kg)
    const crateScale = 0.82 + ((Math.min(200, Math.max(10, mass)) - 10) / 190) * 0.62;
    crateGroup.scale.setScalar(crateScale);
    crateGroup.position.set(0, 0.75 * crateScale, 0);

    // Show extra iron mass plates progressively above 40kg, 90kg, 140kg
    weightPlates[0].visible = mass >= 45;
    weightPlates[1].visible = mass >= 95;
    weightPlates[2].visible = mass >= 145;

    const halfCrateWidth = 0.75 * crateScale;
    const pushDir = applied >= 0 ? 1 : -1;
    const isPushing = Math.abs(applied) >= 1;

    // Position pusher cleanly against crate edge
    if (isPushing) {
      pusherRoot.position.set(-pushDir * (halfCrateWidth + 0.62), 0, 0);
      pusherRoot.rotation.y = pushDir > 0 ? 0 : Math.PI;
      const lean = Math.min(0.42, (Math.abs(applied) / 500) * 0.42);
      torsoPivot.rotation.z = -lean;
      armLeft.rotation.z = 0.12 + lean * 0.5;
      armRight.rotation.z = 0.12 + lean * 0.5;
    } else {
      pusherRoot.position.set(-(halfCrateWidth + 0.85), 0, 0);
      pusherRoot.rotation.y = 0;
      torsoPivot.rotation.z = 0;
      armLeft.rotation.z = -0.85;
      armRight.rotation.z = -0.85;
    }

    // Leg striding animation proportional to velocity or push effort
    const speedMag = Math.abs(state.velocity);
    if (speedMag > 0.05) {
      const amp = Math.min(0.55, 0.18 + speedMag * 0.06);
      legLeft.rotation.z = Math.sin(stridePhase) * amp;
      legRight.rotation.z = -Math.sin(stridePhase) * amp;
    } else if (isPushing) {
      // Braced stance against static friction
      legLeft.rotation.z = 0.28;
      legRight.rotation.z = -0.26;
    } else {
      legLeft.rotation.z = 0;
      legRight.rotation.z = 0;
    }

    // Move entire assembly along X track
    movingAssembly.position.set(state.position, 0, 0);

    // Update 3D Vector Arrows
    const midY = 0.75 * crateScale;
    if (Math.abs(applied) >= 0.5) {
      const sideX = applied >= 0 ? halfCrateWidth + 0.15 : -(halfCrateWidth + 0.15);
      appliedArrow.group.position.set(sideX, midY + 0.18, 0);
      appliedArrow.setVector(applied, 3.8);
    } else {
      appliedArrow.setVector(0);
    }

    if (Math.abs(state.effectiveOpposingForce) >= 0.5) {
      const oppX = state.effectiveOpposingForce >= 0 ? halfCrateWidth + 0.15 : -(halfCrateWidth + 0.15);
      opposingArrow.group.position.set(oppX, 0.26, 0.45);
      opposingArrow.setVector(state.effectiveOpposingForce, 3.4);
    } else {
      opposingArrow.setVector(0);
    }

    netArrow.group.position.set(0, 1.55 * crateScale + 0.55, 0);
    netArrow.setVector(state.netForce, 4.0);
  };

  syncVisuals(initialParams);

  return {
    setParams(nextParams) {
      syncVisuals(nextParams);
    },
    update(dt, _elapsed, params, isPlaying) {
      const applied = Number(params.appliedForce ?? 0);
      const mass = Number(params.mass ?? 50);
      const opposingSetting = Number(params.opposingForce ?? 60);
      const frictionOn = params.frictionEnabled !== false;

      if (isPlaying) {
        state = computeForceMotionStep(state, applied, mass, opposingSetting, frictionOn, dt);
        stridePhase += dt * (2.5 + Math.abs(state.velocity) * 2.8);
      } else {
        // Still recompute instantaneous forces for synchronized readouts when paused
        const preview = computeForceMotionStep(
          { ...state, velocity: state.velocity },
          applied,
          mass,
          opposingSetting,
          frictionOn,
          0
        );
        state.appliedForce = preview.appliedForce;
        state.effectiveOpposingForce = preview.effectiveOpposingForce;
        state.netForce = preview.netForce;
        state.acceleration = preview.acceleration;
        state.mass = preview.mass;
        state.frictionEnabled = preview.frictionEnabled;
        state.opposingSetting = preview.opposingSetting;
      }

      syncVisuals(params);
    },
    getReadouts(): Interactive3DReadout[] {
      const dirLabel =
        Math.abs(state.velocity) > 0.04
          ? state.velocity > 0
            ? 'Right →'
            : '← Left'
          : Math.abs(state.netForce) > 0.5
          ? state.netForce > 0
            ? 'Starting Right →'
            : '← Starting Left'
          : 'Stationary';

      return [
        {
          id: 'appliedForce',
          label: 'Applied Force',
          value: `${state.appliedForce >= 0 ? '+' : ''}${state.appliedForce.toFixed(0)}`,
          unit: 'N',
          accent: 'blue',
        },
        {
          id: 'opposingForce',
          label: 'Opposing Force',
          value: `${state.effectiveOpposingForce >= 0 && state.effectiveOpposingForce !== 0 ? '+' : ''}${state.effectiveOpposingForce.toFixed(0)}`,
          unit: 'N',
          accent: 'amber',
        },
        {
          id: 'netForce',
          label: 'Net Force (F_net)',
          value: `${state.netForce >= 0 && state.netForce !== 0 ? '+' : ''}${state.netForce.toFixed(1)}`,
          unit: 'N',
          accent: state.netForce === 0 ? 'neutral' : 'emerald',
        },
        {
          id: 'mass',
          label: 'Mass (m)',
          value: state.mass.toFixed(0),
          unit: 'kg',
          accent: 'neutral',
        },
        {
          id: 'acceleration',
          label: 'Acceleration (a)',
          value: `${state.acceleration >= 0 && state.acceleration !== 0 ? '+' : ''}${state.acceleration.toFixed(2)}`,
          unit: 'm/s²',
          accent: 'cyan',
        },
        {
          id: 'velocity',
          label: 'Velocity (v)',
          value: `${state.velocity >= 0 && state.velocity !== 0 ? '+' : ''}${state.velocity.toFixed(2)}`,
          unit: 'm/s',
          accent: 'blue',
        },
        {
          id: 'direction',
          label: 'Direction',
          value: dirLabel,
          accent: Math.abs(state.velocity) > 0.04 ? 'emerald' : 'neutral',
        },
        {
          id: 'position',
          label: 'Displacement (x)',
          value: state.position.toFixed(2),
          unit: 'm',
          accent: 'neutral',
        },
      ];
    },
    reset() {
      state = {
        ...state,
        position: 0,
        velocity: 0,
        acceleration: 0,
      };
      stridePhase = 0;
      syncVisuals({
        appliedForce: state.appliedForce,
        mass: state.mass,
        opposingForce: state.opposingSetting,
        frictionEnabled: state.frictionEnabled,
      });
    },
    dispose() {
      scene.remove(root);
      disposeObject3D(root);
      floorTex.dispose();
      woodTex.dispose();
    },
  };
}
