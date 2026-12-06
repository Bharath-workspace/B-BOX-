import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Interactive3DReadout, Interactive3DSpec } from '../../types';
import { ThreeSceneController, isSoftwareWebGLRenderer } from './threeScenes/sharedTextures';
import { buildForceMotionScene } from './threeScenes/forceMotionScene';
import { buildSolarSystemScene } from './threeScenes/solarSystemScene';
import { buildHumanHeartScene } from './threeScenes/humanHeartScene';
import { buildMoleculeScene } from './threeScenes/moleculeScene';
import {
  buildCell3DScene,
  buildElectricMotorOrCircuitScene,
  buildGeometry3DScene,
  buildPulleyMachineScene,
} from './threeScenes/mechanicsElectricityGeometryScene';
import { buildCustomPrimitivesScene } from './threeScenes/customPrimitivesScene';

export interface ThreeDLearningEngineHandle {
  resetCamera: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  applyPreset: (position: [number, number, number], target: [number, number, number]) => void;
  resetScene: () => void;
}

interface ThreeDLearningEngineProps {
  spec: Interactive3DSpec;
  params: Record<string, number | boolean | string>;
  isPlaying: boolean;
  theme: 'light' | 'dark';
  onReadoutsUpdate: (readouts: Interactive3DReadout[]) => void;
  onPartSelected?: (partId: string) => void;
  fallbackTitle: string;
  fallbackDescription: string;
}

export const ThreeDLearningEngine = React.forwardRef<ThreeDLearningEngineHandle, ThreeDLearningEngineProps>(
  ({ spec, params, isPlaying, theme, onReadoutsUpdate, onPartSelected, fallbackTitle, fallbackDescription }, ref) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglUnavailable, setWebglUnavailable] = useState(false);

    const paramsRef = useRef(params);
    const isPlayingRef = useRef(isPlaying);
    const onReadoutsRef = useRef(onReadoutsUpdate);
    const onPartSelectedRef = useRef(onPartSelected);

    paramsRef.current = params;
    isPlayingRef.current = isPlaying;
    onReadoutsRef.current = onReadoutsUpdate;
    onPartSelectedRef.current = onPartSelected;

    const controllerRef = useRef<ThreeSceneController | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);

    const defaultCamPos = spec.camera?.position || [6.5, 4.5, 8.5];
    const defaultCamTarget = spec.camera?.target || [0, 1.2, 0];

    useImperativeHandle(ref, () => ({
      resetCamera() {
        const cam = cameraRef.current;
        const ctrl = controlsRef.current;
        if (!cam || !ctrl) return;
        cam.position.set(defaultCamPos[0], defaultCamPos[1], defaultCamPos[2]);
        ctrl.target.set(defaultCamTarget[0], defaultCamTarget[1], defaultCamTarget[2]);
        ctrl.update();
      },
      zoomIn() {
        const cam = cameraRef.current;
        const ctrl = controlsRef.current;
        if (!cam || !ctrl) return;
        const offset = cam.position.clone().sub(ctrl.target);
        const minD = spec.camera?.minDistance ?? 2.2;
        if (offset.length() > minD * 1.15) {
          offset.multiplyScalar(0.84);
          cam.position.copy(ctrl.target).add(offset);
          ctrl.update();
        }
      },
      zoomOut() {
        const cam = cameraRef.current;
        const ctrl = controlsRef.current;
        if (!cam || !ctrl) return;
        const offset = cam.position.clone().sub(ctrl.target);
        const maxD = spec.camera?.maxDistance ?? 38;
        if (offset.length() < maxD * 0.9) {
          offset.multiplyScalar(1.18);
          cam.position.copy(ctrl.target).add(offset);
          ctrl.update();
        }
      },
      applyPreset(position, target) {
        const cam = cameraRef.current;
        const ctrl = controlsRef.current;
        if (!cam || !ctrl) return;
        cam.position.set(position[0], position[1], position[2]);
        ctrl.target.set(target[0], target[1], target[2]);
        ctrl.update();
      },
      resetScene() {
        controllerRef.current?.reset();
        const r = controllerRef.current?.getReadouts();
        if (r) onReadoutsRef.current(r);
      },
    }));

    // Push React parameter changes directly to active ThreeSceneController without rebuilding WebGL context
    useEffect(() => {
      if (controllerRef.current) {
        controllerRef.current.setParams(params);
        onReadoutsRef.current(controllerRef.current.getReadouts());
      }
    }, [params]);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isDark = theme === 'dark';
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglUnavailable(true);
        return;
      }

      const gl = renderer.getContext();
      const softwareMode = isSoftwareWebGLRenderer(gl);

      const width = Math.max(300, container.clientWidth || 640);
      const height = Math.max(260, container.clientHeight || 420);

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = isDark ? 1.05 : 1.08;
      if (!softwareMode) {
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }

      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.touchAction = 'none';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const isSpace = spec.domain === 'solar_system';
      scene.background = new THREE.Color(isSpace ? 0x050816 : isDark ? 0x090d16 : 0xeef2f7);

      // Subtle studio procedural environment reflection (disposed after texture extraction)
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new RoomEnvironment();
      const envRT = pmrem.fromScene(envScene, 0.04);
      scene.environment = envRT.texture;
      envScene.dispose();
      pmrem.dispose();

      // 3-point + hemisphere calibrated lighting
      const hemi = new THREE.HemisphereLight(isDark ? 0xdbeafe : 0xffffff, isDark ? 0x1e293b : 0x94a3b8, isSpace ? 0.45 : 0.75);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xffffff, isSpace ? 0.95 : 1.35);
      keyLight.position.set(7.5, 11.5, 8.5);
      if (!softwareMode) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 1;
        keyLight.shadow.camera.far = 36;
        keyLight.shadow.camera.left = -12;
        keyLight.shadow.camera.right = 12;
        keyLight.shadow.camera.top = 12;
        keyLight.shadow.camera.bottom = -12;
      }
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.55);
      rimLight.position.set(-7, 5, -6);
      scene.add(rimLight);

      const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 160);
      camera.position.set(defaultCamPos[0], defaultCamPos[1], defaultCamPos[2]);
      cameraRef.current = camera;

      const orbitControls = new OrbitControls(camera, renderer.domElement);
      orbitControls.enableDamping = true;
      orbitControls.dampingFactor = 0.075;
      orbitControls.enablePan = true;
      orbitControls.minDistance = spec.camera?.minDistance ?? 2.2;
      orbitControls.maxDistance = spec.camera?.maxDistance ?? 38;
      orbitControls.maxPolarAngle = spec.domain === 'solar_system' || spec.domain === 'molecule' ? Math.PI * 0.95 : Math.PI * 0.485;
      orbitControls.target.set(defaultCamTarget[0], defaultCamTarget[1], defaultCamTarget[2]);
      orbitControls.update();
      controlsRef.current = orbitControls;

      // Instantiate domain-specific Three.js controller
      let controller: ThreeSceneController;
      switch (spec.domain) {
        case 'force_motion':
          controller = buildForceMotionScene(scene, isDark, paramsRef.current);
          break;
        case 'solar_system':
          controller = buildSolarSystemScene(scene, isDark, paramsRef.current);
          break;
        case 'human_heart':
          controller = buildHumanHeartScene(scene, isDark, paramsRef.current);
          break;
        case 'molecule':
          controller = buildMoleculeScene(scene, isDark, paramsRef.current, spec.molecule);
          break;
        case 'pulley_machine':
          controller = buildPulleyMachineScene(scene, isDark, paramsRef.current);
          break;
        case 'electric_motor':
        case 'circuit_3d':
          controller = buildElectricMotorOrCircuitScene(scene, isDark, paramsRef.current, spec.domain);
          break;
        case 'geometry_3d':
          controller = buildGeometry3DScene(scene, isDark, paramsRef.current);
          break;
        case 'cell_3d':
          controller = buildCell3DScene(scene, isDark, paramsRef.current);
          break;
        case 'custom_primitives':
        default:
          controller = buildCustomPrimitivesScene(scene, isDark, paramsRef.current, spec.customPrimitives);
          break;
      }

      controllerRef.current = controller;
      onReadoutsRef.current(controller.getReadouts());

      // Raycasting for object selection (click vs drag protection)
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };

      const handlePointerDown = (e: PointerEvent) => {
        downPos = { x: e.clientX, y: e.clientY };
      };

      const handlePointerUp = (e: PointerEvent) => {
        if (!controller.handleClick) return;
        const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
        if (dist > 6) return; // Ignore camera orbit drags
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const res = controller.handleClick(raycaster);
        if (res?.selectedPartId) {
          onPartSelectedRef.current?.(res.selectedPartId);
          onReadoutsRef.current(controller.getReadouts());
        }
      };

      renderer.domElement.addEventListener('pointerdown', handlePointerDown);
      renderer.domElement.addEventListener('pointerup', handlePointerUp);

      // ResizeObserver handles inline & fullscreen transitions smoothly on the same instance
      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const w = Math.max(240, Math.floor(entry.contentRect.width));
        const h = Math.max(240, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
      resizeObserver.observe(container);

      // Visibility + IntersectionObserver throttling to keep GPU cool offscreen
      let isTabVisible = !document.hidden;
      let isInViewport = true;
      let isContextLost = false;

      const handleVisibilityChange = () => {
        isTabVisible = !document.hidden;
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);

      const intersectionObserver = new IntersectionObserver(
        (entries) => {
          if (entries[0]) {
            isInViewport = entries[0].isIntersecting;
          }
        },
        { threshold: 0.05 }
      );
      intersectionObserver.observe(container);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        isContextLost = true;
      };
      const handleContextRestored = () => {
        isContextLost = false;
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      // Animation loop with throttled React HUD telemetry push (~10 Hz)
      let rafId = 0;
      let lastTime = performance.now();
      let elapsed = 0;
      let lastReadoutPush = 0;

      const animate = (now: number) => {
        rafId = requestAnimationFrame(animate);
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        if (!isTabVisible || !isInViewport || isContextLost) {
          return;
        }

        if (isPlayingRef.current) {
          elapsed += dt;
        }

        controller.update(dt, elapsed, paramsRef.current, isPlayingRef.current);
        orbitControls.update();
        renderer.render(scene, camera);

        if (now - lastReadoutPush > 100) {
          lastReadoutPush = now;
          onReadoutsRef.current(controller.getReadouts());
        }
      };

      rafId = requestAnimationFrame(animate);

      return () => {
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
        renderer.domElement.removeEventListener('pointerup', handlePointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        orbitControls.dispose();
        controller.dispose();
        controllerRef.current = null;
        cameraRef.current = null;
        controlsRef.current = null;
        envRT.dispose();
        renderer.dispose();
      };
    }, [spec.domain, spec.molecule, spec.customPrimitives, theme]);

    if (webglUnavailable) {
      return (
        <div
          className={`w-full h-full flex flex-col items-center justify-center p-6 text-center rounded-2xl border ${
            theme === 'dark'
              ? 'bg-[#0b101b] border-white/10 text-slate-200'
              : 'bg-slate-100 border-slate-200 text-slate-800'
          }`}
        >
          <p className="text-sm font-bold mb-1">{fallbackTitle}</p>
          <p className="text-xs opacity-75 max-w-md">{fallbackDescription}</p>
          <p className="text-[11px] opacity-60 mt-3">
            Hardware-accelerated 3D WebGL is unavailable in this browser environment, but parameter calculations and equations remain active below.
          </p>
        </div>
      );
    }

    return <div ref={mountRef} className="w-full h-full relative select-none" />;
  }
);

ThreeDLearningEngine.displayName = 'ThreeDLearningEngine';
export default ThreeDLearningEngine;
