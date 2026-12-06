import * as THREE from 'three';
import { Interactive3DReadout } from '../../../types';

export interface ThreeSceneController {
  update: (dt: number, elapsed: number, params: Record<string, any>, isPlaying: boolean) => void;
  setParams: (params: Record<string, any>) => void;
  handleClick?: (raycaster: THREE.Raycaster) => { selectedPartId?: string } | null;
  getReadouts: () => Interactive3DReadout[];
  reset: () => void;
  dispose: () => void;
}

/**
 * Safely dispose geometries, materials, and textures attached to an Object3D subtree.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj: any) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      if (!mat) continue;
      for (const key of Object.keys(mat)) {
        const val = mat[key];
        if (val && typeof val === 'object' && typeof val.dispose === 'function') {
          val.dispose();
        }
      }
      if (typeof mat.dispose === 'function') {
        mat.dispose();
      }
    }
  });
}

/**
 * Detect software WebGL renderers (e.g. SwiftShader/llvmpipe) to disable heavy shadow passes safely.
 */
export function isSoftwareWebGLRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
      if (/swiftshader|llvmpipe|softpipe|software|mesa offscreen/i.test(rendererStr)) {
        return true;
      }
    }
  } catch {
    // Ignore extension access failures cleanly
  }
  return false;
}

/**
 * Procedural calibrated metric floor grid texture (zero external HTTP requests).
 */
export function createMetricFloorTexture(isDark: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isDark ? '#0b1120' : '#f1f5f9';
  ctx.fillRect(0, 0, size, size);

  // Fine minor grid
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.06)';
  ctx.lineWidth = 1;
  const minor = size / 8;
  for (let i = 0; i <= 8; i++) {
    const p = i * minor;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Major meter line
  ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.22)' : 'rgba(37, 99, 235, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Procedural wooden crate plank texture with subtle wood grain and corner framing.
 */
export function createWoodCrateTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c48a47';
  ctx.fillRect(0, 0, size, size);

  // Horizontal planks
  const plankCount = 5;
  const plankH = size / plankCount;
  for (let i = 0; i < plankCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#be8342' : '#c98e4c';
    ctx.fillRect(0, i * plankH, size, plankH - 3);
    ctx.fillStyle = 'rgba(68, 36, 14, 0.45)';
    ctx.fillRect(0, (i + 1) * plankH - 3, size, 3);

    // Subtle wood grain lines
    ctx.strokeStyle = 'rgba(92, 50, 18, 0.22)';
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 6; g++) {
      const y = i * plankH + 12 + g * 14;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.35, y + ((g % 2) ? 4 : -4), size * 0.7, y - ((g % 2) ? 3 : -3), size, y);
      ctx.stroke();
    }
  }

  // Outer perimeter wooden frame
  ctx.strokeStyle = '#9a632b';
  ctx.lineWidth = 44;
  ctx.strokeRect(22, 22, size - 44, size - 44);

  ctx.strokeStyle = 'rgba(42, 22, 8, 0.5)';
  ctx.lineWidth = 4;
  ctx.strokeRect(44, 44, size - 88, size - 88);

  // Diagonal brace
  ctx.strokeStyle = '#a86e33';
  ctx.lineWidth = 28;
  ctx.beginPath();
  ctx.moveTo(42, size - 42);
  ctx.lineTo(size - 42, 42);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Procedural planet albedo texture (smooth latitude bands & continents/storms).
 */
export function createPlanetTexture(
  primaryHex: string,
  secondaryHex: string,
  banded: boolean = false
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, secondaryHex);
  grad.addColorStop(0.5, primaryHex);
  grad.addColorStop(1, secondaryHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (banded) {
    for (let y = 0; y < h; y += 12) {
      ctx.fillStyle = (y / 12) % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.10)';
      ctx.fillRect(0, y, w, 6 + ((y * 7) % 5));
    }
  } else {
    // Organic patches
    ctx.fillStyle = secondaryHex;
    ctx.globalAlpha = 0.45;
    for (let i = 0; i < 24; i++) {
      const cx = ((i * 97) % w);
      const cy = 24 + ((i * 53) % (h - 48));
      const rx = 18 + ((i * 19) % 42);
      const ry = 10 + ((i * 13) % 24);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, (i % 5) * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural radial texture for Saturn's rings.
 */
export function createSaturnRingTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0.0, 'rgba(214, 194, 158, 0.05)');
  grad.addColorStop(0.18, 'rgba(226, 207, 173, 0.85)');
  grad.addColorStop(0.45, 'rgba(196, 175, 138, 0.45)');
  grad.addColorStop(0.55, 'rgba(40, 35, 30, 0.12)'); // Cassini division
  grad.addColorStop(0.75, 'rgba(232, 214, 180, 0.88)');
  grad.addColorStop(1.0, 'rgba(214, 194, 158, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Build a solid 3D Vector Arrow (cylinder shaft + cone head) along +X or -X with clean scaling.
 */
export function create3DForceArrow(colorHex: number): {
  group: THREE.Group;
  setVector: (signedMagnitude: number, maxVisualLength?: number) => void;
} {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.22,
    roughness: 0.3,
    metalness: 0.15
  });

  const shaftGeo = new THREE.CylinderGeometry(0.075, 0.075, 1, 16);
  // Rotate so cylinder points along +X and pivot at origin (base = 0)
  shaftGeo.rotateZ(-Math.PI / 2);
  shaftGeo.translate(0.5, 0, 0);

  const headGeo = new THREE.ConeGeometry(0.18, 0.42, 20);
  headGeo.rotateZ(-Math.PI / 2);
  headGeo.translate(0.21, 0, 0);

  const shaft = new THREE.Mesh(shaftGeo, mat);
  const head = new THREE.Mesh(headGeo, mat);
  shaft.castShadow = true;
  head.castShadow = true;

  group.add(shaft);
  group.add(head);

  const setVector = (signedMagnitude: number, maxVisualLength: number = 4.2) => {
    const absMag = Math.abs(signedMagnitude);
    if (absMag < 0.5) {
      group.visible = false;
      return;
    }
    group.visible = true;
    group.rotation.y = signedMagnitude >= 0 ? 0 : Math.PI;
    const totalLen = Math.min(maxVisualLength, 0.65 + (absMag / 500) * (maxVisualLength - 0.65));
    const headLen = 0.42;
    const shaftLen = Math.max(0.15, totalLen - headLen);
    shaft.scale.set(shaftLen, 1, 1);
    head.position.set(shaftLen, 0, 0);
  };

  return { group, setVector };
}
