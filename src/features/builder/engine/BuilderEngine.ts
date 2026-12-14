import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  BUILDER_COLORS,
  BUILDER_MATERIALS,
  BUILDER_SHAPES,
  type BlockTuple,
  type BuilderTool,
  type LabelData,
  type QualityTier,
} from '../types/builder.types';
import { createMaterialTexture } from './textures';

const MAX_INSTANCES_PER_POOL = 2500;
const HALF_GRID = 12; // -12..11 => 24x24m site

interface EngineCallbacks {
  onChange: (blocks: BlockTuple[], labels: LabelData[]) => void;
  onEyedrop?: (matId: number, colorIdx: number, shapeId: number) => void;
  onRequestLabel?: (x: number, y: number, z: number) => void;
}

function keyOf(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

function createShapeGeometry(shapeId: number): THREE.BufferGeometry {
  switch (shapeId) {
    case 1: {
      // Slab (half-height)
      const g = new THREE.BoxGeometry(1, 0.45, 1);
      g.translate(0, -0.275, 0);
      return g;
    }
    case 2: {
      // Wall panel
      return new THREE.BoxGeometry(1, 1, 0.32);
    }
    case 3: {
      // Pillar / column
      return new THREE.BoxGeometry(0.42, 1, 0.42);
    }
    case 4: {
      // Roof slope wedge
      const shape = new THREE.Shape();
      shape.moveTo(-0.5, -0.5);
      shape.lineTo(0.5, -0.5);
      shape.lineTo(-0.5, 0.5);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
      geo.translate(0, 0, -0.5);
      return geo;
    }
    case 5: {
      // Stairs (stepped wedge approximation)
      const shape = new THREE.Shape();
      shape.moveTo(-0.5, -0.5);
      shape.lineTo(0.5, -0.5);
      shape.lineTo(0.5, 0);
      shape.lineTo(0, 0);
      shape.lineTo(0, 0.5);
      shape.lineTo(-0.5, 0.5);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
      geo.translate(0, 0, -0.5);
      return geo;
    }
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

function createSignSprite(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect(16, 20, 480, 88, 28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 36px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 32), 256, 65, 440);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.8, 0.7, 1);
  sprite.renderOrder = 20;
  return sprite;
}

export class BuilderEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private groundPlane: THREE.Mesh;
  private gridHelper: THREE.GridHelper;
  private ghostMesh: THREE.Mesh;
  private labelGroup = new THREE.Group();

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private pools = new Map<string, THREE.InstancedMesh>();

  private blocksMap = new Map<string, BlockTuple>();
  private labels: LabelData[] = [];

  private undoStack: { blocks: BlockTuple[]; labels: LabelData[] }[] = [];
  private redoStack: { blocks: BlockTuple[]; labels: LabelData[] }[] = [];

  private tool: BuilderTool = 'place';
  private activeMatId = 0;
  private activeColorIdx = 0;
  private activeShapeId = 0;
  private activeRot = 0;
  private sliceMaxY: number | null = null;
  private quality: QualityTier = 'balanced';

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private lastMousePos = { x: 0, y: 0 };
  private wallAnchor: { x: number; y: number; z: number } | null = null;
  private pressedKeys = new Set<string>();
  private lastFrameTime = performance.now();
  private rafPending = false;
  private disposed = false;

  constructor(container: HTMLElement, quality: QualityTier, callbacks: EngineCallbacks) {
    this.container = container;
    this.quality = quality;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dbeafe');

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.2, 220);
    this.camera.position.set(15, 13, 15);

    this.renderer = new THREE.WebGLRenderer({
      antialias: quality === 'ultra',
      preserveDrawingBuffer: true, // Needed for WebP blueprint thumbnail capture
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    this.controls.minDistance = 3;
    this.controls.maxDistance = 52;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.controls.target.set(0, 1, 0);
    this.controls.addEventListener('change', () => this.requestRender());

    // Lighting
    this.hemiLight = new THREE.HemisphereLight('#ffffff', '#94a3b8', 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fffbeb', 1.15);
    this.sunLight.position.set(16, 26, 14);
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 70;
    const d = 18;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    // Ground & Grid
    const groundGeo = new THREE.PlaneGeometry(60, 60);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshLambertMaterial({ color: '#e2e8f0' });
    this.groundPlane = new THREE.Mesh(groundGeo, groundMat);
    this.groundPlane.position.y = -0.5;
    this.groundPlane.receiveShadow = true;
    this.scene.add(this.groundPlane);

    this.gridHelper = new THREE.GridHelper(24, 24, '#64748b', '#cbd5e1');
    this.gridHelper.position.set(-0.5, -0.495, -0.5);
    this.scene.add(this.gridHelper);

    // Ghost preview block
    const ghostGeo = new THREE.BoxGeometry(1.01, 1.01, 1.01);
    const ghostMat = new THREE.MeshBasicMaterial({
      color: '#0066ff',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.ghostMesh = new THREE.Mesh(ghostGeo, ghostMat);
    this.ghostMesh.visible = false;
    this.scene.add(this.ghostMesh);

    this.scene.add(this.labelGroup);

    this.buildGeometriesAndMaterials(quality);
    this.applyQuality(quality);

    this.bindEvents();
    this.requestRender();
  }

  private buildGeometriesAndMaterials(quality: QualityTier) {
    // Clear existing pools
    for (const pool of this.pools.values()) {
      this.scene.remove(pool);
      pool.dispose();
    }
    this.pools.clear();
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());

    this.geometries = BUILDER_SHAPES.map((s) => createShapeGeometry(s.id));
    const texSize: 128 | 256 = quality === 'ultra' ? 256 : 128;

    this.materials = BUILDER_MATERIALS.map((spec) => {
      const map = spec.transparent ? undefined : createMaterialTexture(spec.id, texSize);
      if (quality === 'low') {
        return new THREE.MeshLambertMaterial({
          map,
          transparent: spec.transparent,
          opacity: spec.opacity ?? 1,
        });
      }
      if (spec.transparent && quality === 'ultra') {
        return new THREE.MeshPhysicalMaterial({
          color: '#ffffff',
          roughness: 0.08,
          metalness: 0.05,
          transparent: true,
          opacity: 0.45,
          reflectivity: 0.9,
        });
      }
      return new THREE.MeshStandardMaterial({
        map,
        roughness: spec.roughness,
        metalness: spec.metalness,
        transparent: spec.transparent,
        opacity: spec.opacity ?? 1,
      });
    });

    // Create InstancedMesh pools for every (matId, shapeId)
    for (const matSpec of BUILDER_MATERIALS) {
      for (const shapeSpec of BUILDER_SHAPES) {
        const pool = new THREE.InstancedMesh(
          this.geometries[shapeSpec.id],
          this.materials[matSpec.id],
          MAX_INSTANCES_PER_POOL
        );
        pool.count = 0;
        pool.castShadow = !matSpec.transparent;
        pool.receiveShadow = true;
        pool.frustumCulled = false;
        pool.userData = { matId: matSpec.id, shapeId: shapeSpec.id };
        this.scene.add(pool);
        this.pools.set(`${matSpec.id}:${shapeSpec.id}`, pool);
      }
    }
  }

  public applyQuality(nextQuality: QualityTier) {
    const prevTex = this.quality === 'ultra' ? 256 : 128;
    const nextTex = nextQuality === 'ultra' ? 256 : 128;
    this.quality = nextQuality;

    const maxDpr = nextQuality === 'low' ? 1 : nextQuality === 'balanced' ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));

    const enableShadows = nextQuality === 'ultra';
    this.renderer.shadowMap.enabled = enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sunLight.castShadow = enableShadows;

    this.scene.fog = enableShadows ? new THREE.Fog('#dbeafe', 28, 70) : null;

    if (prevTex !== nextTex) {
      this.buildGeometriesAndMaterials(nextQuality);
      this.rebuildInstances();
    }
    this.requestRender();
  }

  public loadState(blocks: BlockTuple[], labels: LabelData[]) {
    this.blocksMap.clear();
    for (const b of blocks) {
      this.blocksMap.set(keyOf(b[0], b[1], b[2]), b);
    }
    this.labels = [...labels];
    this.undoStack = [];
    this.redoStack = [];
    this.rebuildInstances();
    this.rebuildLabels();
  }

  public setTool(tool: BuilderTool) {
    this.tool = tool;
    this.wallAnchor = null;
    this.ghostMesh.visible = false;
    this.requestRender();
  }

  public setBrush(matId: number, colorIdx: number, shapeId: number, rot: number) {
    this.activeMatId = matId;
    this.activeColorIdx = colorIdx;
    this.activeShapeId = shapeId;
    this.activeRot = rot;
  }

  public setSliceMaxY(maxY: number | null) {
    this.sliceMaxY = maxY;
    this.rebuildInstances();
  }

  public set2DTopDown(enabled: boolean) {
    if (enabled) {
      this.camera.position.set(0, 28, 0.01);
      this.controls.target.set(0, 0, 0);
      this.controls.enableRotate = false;
    } else {
      this.camera.position.set(15, 13, 15);
      this.controls.target.set(0, 1, 0);
      this.controls.enableRotate = true;
    }
    this.controls.update();
    this.requestRender();
  }

  public addOrUpdateLabel(x: number, y: number, z: number, text: string) {
    this.pushUndo();
    const clean = text.trim().slice(0, 60);
    if (!clean) return;
    const existingIdx = this.labels.findIndex((l) => l.x === x && l.y === y && l.z === z);
    if (existingIdx >= 0) {
      this.labels[existingIdx] = { ...this.labels[existingIdx], text: clean };
    } else if (this.labels.length < 60) {
      this.labels.push({
        id: `lbl-${Date.now().toString(36)}`,
        x,
        y,
        z,
        text: clean,
      });
    }
    this.rebuildLabels();
    this.emitChange();
  }

  public removeLabel(id: string) {
    this.pushUndo();
    this.labels = this.labels.filter((l) => l.id !== id);
    this.rebuildLabels();
    this.emitChange();
  }

  public undo() {
    const snap = this.undoStack.pop();
    if (!snap) return;
    this.redoStack.push({
      blocks: Array.from(this.blocksMap.values()),
      labels: [...this.labels],
    });
    this.blocksMap.clear();
    snap.blocks.forEach((b) => this.blocksMap.set(keyOf(b[0], b[1], b[2]), b));
    this.labels = [...snap.labels];
    this.rebuildInstances();
    this.rebuildLabels();
    this.emitChange();
  }

  public redo() {
    const snap = this.redoStack.pop();
    if (!snap) return;
    this.undoStack.push({
      blocks: Array.from(this.blocksMap.values()),
      labels: [...this.labels],
    });
    this.blocksMap.clear();
    snap.blocks.forEach((b) => this.blocksMap.set(keyOf(b[0], b[1], b[2]), b));
    this.labels = [...snap.labels];
    this.rebuildInstances();
    this.rebuildLabels();
    this.emitChange();
  }

  public clearAll() {
    if (this.blocksMap.size === 0 && this.labels.length === 0) return;
    this.pushUndo();
    this.blocksMap.clear();
    this.labels = [];
    this.rebuildInstances();
    this.rebuildLabels();
    this.emitChange();
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public async captureThumbnailBlob(): Promise<Blob | null> {
    this.ghostMesh.visible = false;
    this.renderer.render(this.scene, this.camera);
    return new Promise((resolve) => {
      this.renderer.domElement.toBlob((blob) => resolve(blob), 'image/webp', 0.78);
    });
  }

  private pushUndo() {
    this.undoStack.push({
      blocks: Array.from(this.blocksMap.values()),
      labels: [...this.labels],
    });
    if (this.undoStack.length > 50) this.undoStack.shift();
    this.redoStack = [];
  }

  private emitChange() {
    this.callbacks.onChange(Array.from(this.blocksMap.values()), [...this.labels]);
  }

  private rebuildInstances() {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const counts = new Map<string, number>();

    for (const key of this.pools.keys()) {
      counts.set(key, 0);
    }

    for (const b of this.blocksMap.values()) {
      const [x, y, z, matId, colorIdx, shapeId, rot] = b;
      if (this.sliceMaxY !== null && y > this.sliceMaxY) continue;

      const poolKey = `${matId}:${shapeId}`;
      const pool = this.pools.get(poolKey);
      if (!pool) continue;

      const idx = counts.get(poolKey) ?? 0;
      if (idx >= MAX_INSTANCES_PER_POOL) continue;

      dummy.position.set(x, y, z);
      dummy.rotation.set(0, (rot * Math.PI) / 2, 0);
      dummy.updateMatrix();
      pool.setMatrixAt(idx, dummy.matrix);

      // Tint: Painted uses chosen palette; natural materials use natural tint unless colorIdx > 0
      const spec = BUILDER_MATERIALS[matId];
      const hex =
        matId === 8 || colorIdx > 0
          ? BUILDER_COLORS[colorIdx] || spec.defaultHex
          : spec.defaultHex;
      color.set(hex);
      pool.setColorAt(idx, color);

      counts.set(poolKey, idx + 1);
    }

    for (const [poolKey, pool] of this.pools.entries()) {
      const count = counts.get(poolKey) ?? 0;
      pool.count = count;
      pool.instanceMatrix.needsUpdate = true;
      if (pool.instanceColor) pool.instanceColor.needsUpdate = true;
      pool.computeBoundingSphere();
    }

    this.requestRender();
  }

  private rebuildLabels() {
    while (this.labelGroup.children.length > 0) {
      const child = this.labelGroup.children[0] as THREE.Sprite;
      child.material.map?.dispose();
      child.material.dispose();
      this.labelGroup.remove(child);
    }
    for (const lbl of this.labels) {
      const sprite = createSignSprite(lbl.text);
      sprite.position.set(lbl.x, lbl.y + 0.9, lbl.z);
      this.labelGroup.add(sprite);
    }
    this.requestRender();
  }

  private pickTarget(clientX: number, clientY: number): {
    placePos: { x: number; y: number; z: number } | null;
    hitPos: { x: number; y: number; z: number } | null;
  } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const activePools = Array.from(this.pools.values()).filter((p) => p.count > 0);
    const hits = this.raycaster.intersectObjects([...activePools, this.groundPlane], false);
    if (hits.length === 0) return { placePos: null, hitPos: null };

    const hit = hits[0];
    if (hit.object === this.groundPlane) {
      const gx = Math.round(hit.point.x);
      const gz = Math.round(hit.point.z);
      if (gx < -HALF_GRID || gx >= HALF_GRID || gz < -HALF_GRID || gz >= HALF_GRID) {
        return { placePos: null, hitPos: null };
      }
      return { placePos: { x: gx, y: 0, z: gz }, hitPos: null };
    }

    // Hit an instanced block
    const pool = hit.object as THREE.InstancedMesh;
    if (hit.instanceId === undefined) return { placePos: null, hitPos: null };
    const mat = new THREE.Matrix4();
    pool.getMatrixAt(hit.instanceId, mat);
    const pos = new THREE.Vector3().setFromMatrixPosition(mat);
    const hx = Math.round(pos.x);
    const hy = Math.round(pos.y);
    const hz = Math.round(pos.z);

    const normal = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0);
    const px = Math.round(hx + normal.x);
    const py = Math.round(hy + normal.y);
    const pz = Math.round(hz + normal.z);

    const validPlace =
      px >= -HALF_GRID &&
      px < HALF_GRID &&
      pz >= -HALF_GRID &&
      pz < HALF_GRID &&
      py >= 0 &&
      py <= 20;

    return {
      placePos: validPlace ? { x: px, y: py, z: pz } : null,
      hitPos: { x: hx, y: hy, z: hz },
    };
  }

  private applyToolAt(clientX: number, clientY: number) {
    const { placePos, hitPos } = this.pickTarget(clientX, clientY);

    if (this.tool === 'place' && placePos) {
      if (this.blocksMap.size >= MAX_INSTANCES_PER_POOL) return;
      this.pushUndo();
      this.blocksMap.set(keyOf(placePos.x, placePos.y, placePos.z), [
        placePos.x,
        placePos.y,
        placePos.z,
        this.activeMatId,
        this.activeColorIdx,
        this.activeShapeId,
        this.activeRot,
      ]);
      this.rebuildInstances();
      this.emitChange();
    } else if (this.tool === 'wall' && placePos) {
      if (!this.wallAnchor) {
        this.wallAnchor = placePos;
        this.ghostMesh.position.set(placePos.x, placePos.y, placePos.z);
        this.ghostMesh.visible = true;
        this.requestRender();
      } else {
        // Draw straight line from wallAnchor to placePos on same Y
        this.pushUndo();
        const x0 = this.wallAnchor.x;
        const z0 = this.wallAnchor.z;
        const x1 = placePos.x;
        const z1 = placePos.z;
        const y = this.wallAnchor.y;
        const steps = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
        for (let i = 0; i <= steps; i++) {
          if (this.blocksMap.size >= MAX_INSTANCES_PER_POOL) break;
          const t = steps === 0 ? 0 : i / steps;
          const bx = Math.round(x0 + (x1 - x0) * t);
          const bz = Math.round(z0 + (z1 - z0) * t);
          this.blocksMap.set(keyOf(bx, y, bz), [
            bx,
            y,
            bz,
            this.activeMatId,
            this.activeColorIdx,
            this.activeShapeId,
            this.activeRot,
          ]);
        }
        this.wallAnchor = null;
        this.rebuildInstances();
        this.emitChange();
      }
    } else if (this.tool === 'erase' && hitPos) {
      this.pushUndo();
      this.blocksMap.delete(keyOf(hitPos.x, hitPos.y, hitPos.z));
      this.rebuildInstances();
      this.emitChange();
    } else if (this.tool === 'paint' && hitPos) {
      const k = keyOf(hitPos.x, hitPos.y, hitPos.z);
      const cur = this.blocksMap.get(k);
      if (cur) {
        this.pushUndo();
        this.blocksMap.set(k, [
          cur[0],
          cur[1],
          cur[2],
          this.activeMatId,
          this.activeColorIdx,
          cur[5],
          cur[6],
        ]);
        this.rebuildInstances();
        this.emitChange();
      }
    } else if (this.tool === 'eyedropper' && hitPos) {
      const cur = this.blocksMap.get(keyOf(hitPos.x, hitPos.y, hitPos.z));
      if (cur && this.callbacks.onEyedrop) {
        this.callbacks.onEyedrop(cur[3], cur[4], cur[5]);
      }
    } else if (this.tool === 'sign') {
      const target = hitPos ?? placePos;
      if (target && this.callbacks.onRequestLabel) {
        this.callbacks.onRequestLabel(target.x, target.y, target.z);
      }
    }
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent) => {
    this.lastMousePos = { x: e.clientX, y: e.clientY };
    if (e.pointerType === 'mouse') {
      const { placePos, hitPos } = this.pickTarget(e.clientX, e.clientY);
      const showPos =
        this.tool === 'erase' || this.tool === 'paint' || this.tool === 'eyedropper'
          ? hitPos
          : placePos;
      if (showPos) {
        this.ghostMesh.position.set(showPos.x, showPos.y, showPos.z);
        (this.ghostMesh.material as THREE.MeshBasicMaterial).color.set(
          this.tool === 'erase' ? '#ef4444' : '#0066ff'
        );
        this.ghostMesh.visible = true;
      } else {
        this.ghostMesh.visible = false;
      }
      this.requestRender();
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return;

    // Left-click: apply active tool
    if (e.button === 0) {
      this.applyToolAt(e.clientX, e.clientY);
      return;
    }

    // Right-click (tap without dragging): quick erase hovered block like Roblox
    if (e.button === 2) {
      const { hitPos } = this.pickTarget(e.clientX, e.clientY);
      if (hitPos) {
        this.pushUndo();
        this.blocksMap.delete(keyOf(hitPos.x, hitPos.y, hitPos.z));
        this.rebuildInstances();
        this.emitChange();
      }
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const k = e.key.toLowerCase();

    if (k === 'backspace' || k === 'delete') {
      const { hitPos } = this.pickTarget(this.lastMousePos.x, this.lastMousePos.y);
      if (hitPos) {
        this.pushUndo();
        this.blocksMap.delete(keyOf(hitPos.x, hitPos.y, hitPos.z));
        this.rebuildInstances();
        this.emitChange();
      }
      return;
    }

    if (['w', 'a', 's', 'd', 'q', 'e', 'c', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', ' '].includes(k)) {
      if (k === ' ') e.preventDefault();
      this.pressedKeys.add(k);
      this.lastFrameTime = performance.now();
      this.requestRender();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.pressedKeys.delete(e.key.toLowerCase());
  };

  private onWindowBlur = () => {
    this.pressedKeys.clear();
  };

  private applyWasdMovement(dtSec: number): boolean {
    if (this.pressedKeys.size === 0) return false;

    const speed = (this.pressedKeys.has('shift') ? 18 : 9.5) * dtSec;
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() > 0.0001) forward.normalize();

    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const move = new THREE.Vector3();

    if (this.pressedKeys.has('w') || this.pressedKeys.has('arrowup')) move.add(forward);
    if (this.pressedKeys.has('s') || this.pressedKeys.has('arrowdown')) move.sub(forward);
    if (this.pressedKeys.has('d') || this.pressedKeys.has('arrowright')) move.add(right);
    if (this.pressedKeys.has('a') || this.pressedKeys.has('arrowleft')) move.sub(right);
    if (this.pressedKeys.has('e') || this.pressedKeys.has(' ')) move.y += 1;
    if (this.pressedKeys.has('q') || this.pressedKeys.has('c')) move.y -= 1;

    if (move.lengthSq() === 0) return false;
    move.normalize().multiplyScalar(speed);

    // Keep camera & target cleanly within the site arena
    const nextTargetX = THREE.MathUtils.clamp(this.controls.target.x + move.x, -26, 26);
    const nextTargetZ = THREE.MathUtils.clamp(this.controls.target.z + move.z, -26, 26);
    const nextTargetY = THREE.MathUtils.clamp(this.controls.target.y + move.y, 0, 24);

    const dx = nextTargetX - this.controls.target.x;
    const dy = nextTargetY - this.controls.target.y;
    const dz = nextTargetZ - this.controls.target.z;

    this.controls.target.set(nextTargetX, nextTargetY, nextTargetZ);
    this.camera.position.add(new THREE.Vector3(dx, dy, dz));
    return true;
  }

  private onResize = () => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.requestRender();
  };

  private bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.onResize);
  }

  public requestRender() {
    if (this.disposed || this.rafPending) return;
    this.rafPending = true;
    requestAnimationFrame(() => {
      this.rafPending = false;
      if (this.disposed) return;
      const now = performance.now();
      const dtSec = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;

      const moved = this.applyWasdMovement(dtSec);
      const changed = this.controls.update();
      this.renderer.render(this.scene, this.camera);
      if (changed || moved || this.pressedKeys.size > 0) {
        this.requestRender();
      }
    });
  }

  public dispose() {
    this.disposed = true;
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.onResize);
    this.controls.dispose();
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
