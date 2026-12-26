import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';

import { createMaterials, type MaterialLib } from './materials';
import { LAYOUT } from './layout';
import { disposeSubtree, setDefaultScrewMaterial } from './builders/helpers';
import { buildMountingBase, buildFrameYoke, buildCradle, buildElectronicsBox } from './builders/frame';
import { buildPanServo, buildTiltServo } from './builders/servos';
import { buildCamera } from './builders/camera';
import { buildBlaster } from './builders/blasters';
import { buildController, buildServoInterface } from './builders/electronics';
import { buildComputer } from './builders/computer';
import { buildPower } from './builders/power';
import { buildSafety } from './builders/safety';
import { buildWiring, type FlowDef } from './builders/wiring';
import { getOption, type ConfigKey, type TurretConfig } from '../config/hardware';

export interface SceneStats {
  fps: number;
  triangles: number;
  calls: number;
  meshes: number;
}

export interface LabelAnchor {
  id: string;
  text: string;
  sub?: string;
  componentId: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface SceneCallbacks {
  onSelect?: (id: string | null) => void;
  onStats?: (stats: SceneStats) => void;
  onAnchors?: (anchors: LabelAnchor[]) => void;
  onHover?: (id: string | null, x: number, y: number) => void;
}

export interface TurretSceneOptions {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  feedCanvas: HTMLCanvasElement;
  callbacks?: SceneCallbacks;
}

interface ExplodeItem {
  obj: THREE.Object3D;
  base: THREE.Vector3;
  offset: THREE.Vector3;
}

interface FlowRuntime {
  def: FlowDef;
  curve: THREE.Curve<THREE.Vector3>;
  parent: THREE.Object3D;
  particles: THREE.Mesh[];
}

interface AnchorDef {
  id: string;
  text: string;
  sub?: string;
  componentId: string;
  get: () => THREE.Vector3;
}

const DEFAULT_HIDDEN = new Set<string>();

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeFloorTexture(mode: 'studio' | 'cad'): THREE.CanvasTexture {
  const size = 1024;
  return canvasTex(size, size, (ctx) => {
    if (mode === 'studio') {
      const g = ctx.createRadialGradient(512, 512, 40, 512, 512, 560);
      g.addColorStop(0, '#202a35');
      g.addColorStop(0.55, '#141b23');
      g.addColorStop(1, '#0a0e13');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      // fine engineering grid
      ctx.lineWidth = 1;
      for (let i = 0; i <= size; i += 32) {
        ctx.strokeStyle = i % 128 === 0 ? 'rgba(140,175,205,0.13)' : 'rgba(120,150,180,0.055)';
        ctx.beginPath();
        ctx.moveTo(i + 0.5, 0);
        ctx.lineTo(i + 0.5, size);
        ctx.moveTo(0, i + 0.5);
        ctx.lineTo(size, i + 0.5);
        ctx.stroke();
      }
      // concentric test-cell rings
      ctx.strokeStyle = 'rgba(160,205,240,0.20)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(512, 512, 255, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(160,205,240,0.11)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(512, 512, 432, 0, Math.PI * 2);
      ctx.stroke();
      // tick marks around inner ring
      ctx.strokeStyle = 'rgba(180,220,250,0.25)';
      for (let a = 0; a < 72; a++) {
        const ang = (a / 72) * Math.PI * 2;
        const r0 = a % 6 === 0 ? 240 : 247;
        ctx.lineWidth = a % 6 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(512 + Math.cos(ang) * r0, 512 + Math.sin(ang) * r0);
        ctx.lineTo(512 + Math.cos(ang) * 255, 512 + Math.sin(ang) * 255);
        ctx.stroke();
      }
      // hazard arc segments in the front sector (toward +Z / canvas down)
      ctx.strokeStyle = 'rgba(233,150,45,0.34)';
      ctx.lineWidth = 7;
      for (let k = -2; k <= 2; k++) {
        const mid = Math.PI / 2 + k * 0.35;
        ctx.beginPath();
        ctx.arc(512, 512, 300, mid - 0.10, mid + 0.10);
        ctx.stroke();
      }
      // circular legend text
      ctx.save();
      ctx.translate(512, 512);
      ctx.fillStyle = 'rgba(180,210,235,0.32)';
      ctx.font = '600 19px "DejaVu Sans Mono", monospace';
      ctx.textAlign = 'center';
      const legend = 'TURRET TEST CELL  ·  CAMERA-GUIDED NERF TURRET  ·  MK-I  ·  INERT PROP  ·  ';
      const chars = legend.split('');
      const step = (Math.PI * 2) / chars.length;
      chars.forEach((ch, i) => {
        ctx.save();
        ctx.rotate(i * step - Math.PI * 0.5);
        ctx.translate(0, -362);
        ctx.fillText(ch, 0, 0);
        ctx.restore();
      });
      ctx.restore();
    } else {
      const g = ctx.createRadialGradient(512, 512, 30, 512, 512, 600);
      g.addColorStop(0, '#0b2035');
      g.addColorStop(1, '#06111c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i <= size; i += 32) {
        ctx.strokeStyle = i % 128 === 0 ? 'rgba(96,186,255,0.30)' : 'rgba(76,152,220,0.13)';
        ctx.lineWidth = i % 128 === 0 ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(i + 0.5, 0);
        ctx.lineTo(i + 0.5, size);
        ctx.moveTo(0, i + 0.5);
        ctx.lineTo(size, i + 0.5);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(120,210,255,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(512, 512, 255, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(512, 512, 432, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

function makeSpriteLabel(text: string, width = 22, height = 5.6): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(6,20,34,0.88)';
    ctx.strokeStyle = '#63c9ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(6, 18, 500, 92, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c9efff';
    ctx.font = '700 54px "DejaVu Sans Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(width, height, 1);
  sp.renderOrder = 30;
  return sp;
}

export class TurretScene {
  readonly canvas: HTMLCanvasElement;
  readonly container: HTMLElement;
  readonly feedCanvas: HTMLCanvasElement;
  private callbacks: SceneCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private mats: MaterialLib;
  private envTexture: THREE.Texture | null = null;
  private resizeObs: ResizeObserver;

  // textures
  private feedTexture: THREE.CanvasTexture;
  private floorStudioTex: THREE.CanvasTexture;
  private floorCadTex: THREE.CanvasTexture;
  private floorMat: THREE.MeshStandardMaterial;
  private floorMesh: THREE.Mesh;

  // graph
  private assemblyRoot = new THREE.Group();
  private baseRoot = new THREE.Group();
  private panPivot = new THREE.Group();
  private tiltPivot = new THREE.Group();
  private flowGroup = new THREE.Group();
  private cadAnnotations = new THREE.Group();
  private selectionHelper: THREE.Box3Helper;

  // state
  private config: TurretConfig | null = null;
  private hidden: Set<string> = new Set(DEFAULT_HIDDEN);
  private selected: string | null = null;
  private hoverId: string | null = null;
  private explodeTarget = 0;
  private explodeAmount = 0;
  private cadMode = false;
  private showPowerFlow = true;
  private showDataFlow = true;
  private autoRotate = false;
  private panDeg = 0;
  private tiltDeg = 0;

  private componentObjects = new Map<string, Set<THREE.Object3D>>();
  private flows: FlowRuntime[] = [];
  private explodeItems: ExplodeItem[] = [];
  private anchorDefs: AnchorDef[] = [];
  private decals: THREE.Mesh[] = [];
  private cadEdges: THREE.LineSegments[] = [];
  private cadOriginal = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private cadSurfaceMat: THREE.MeshStandardMaterial;
  private cadLineMat: THREE.LineBasicMaterial;
  private cadEdgeCache = new Map<string, THREE.EdgesGeometry>();
  private flowGeo = new THREE.SphereGeometry(0.32, 10, 8);
  private flowMats: Record<string, THREE.MeshBasicMaterial>;

  // timing / interaction
  private width = 1;
  private height = 1;
  private firstFitDone = false;
  private elapsed = 0;
  private statsTimer = 0;
  private anchorTimer = 0;
  private fpsSmoothed = 60;
  private lastStats: SceneStats = { fps: 60, triangles: 0, calls: 0, meshes: 0 };
  private feedTimer = 0;
  private tween: {
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    t: number;
    dur: number;
  } | null = null;
  private selectionBoxTimer = 0;
  private raycaster = new THREE.Raycaster();
  private pointerDown = { x: 0, y: 0, t: 0 };
  private lastHoverAt = 0;
  private pointerNdc = new THREE.Vector2();
  private disposed = false;
  private tempV = new THREE.Vector3();

  constructor(opts: TurretSceneOptions) {
    this.canvas = opts.canvas;
    this.container = opts.container;
    this.feedCanvas = opts.feedCanvas;
    this.callbacks = opts.callbacks ?? {};

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070b10');
    this.scene.fog = new THREE.Fog('#070b10', 300, 780);

    this.camera = new THREE.PerspectiveCamera(34, 1, 0.5, 1500);
    this.camera.position.set(92, 72, 110);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.85;
    this.controls.panSpeed = 0.7;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 420;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minPolarAngle = 0.04;
    this.controls.target.set(5, 33, 1);
    this.controls.update();

    this.mats = createMaterials();
    setDefaultScrewMaterial(this.mats.darkSteel as THREE.Material);

    // ---- environment / lights ----
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new RoomEnvironment();
      this.envTexture = pmrem.fromScene(envScene, 0.04).texture;
      this.scene.environment = this.envTexture;
      this.scene.environmentIntensity = 0.62;
      pmrem.dispose();
    } catch (err) {
      console.warn('Environment generation failed', err);
    }
    this.setupLights();

    // ---- floor ----
    this.floorStudioTex = makeFloorTexture('studio');
    this.floorCadTex = makeFloorTexture('cad');
    this.floorMat = new THREE.MeshStandardMaterial({
      map: this.floorStudioTex,
      roughness: 0.82,
      metalness: 0.12,
      envMapIntensity: 0.55,
    });
    this.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(440, 440), this.floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.y = 0;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);
    const outer = new THREE.Mesh(
      new THREE.PlaneGeometry(1600, 1600),
      new THREE.MeshStandardMaterial({ color: 0x05080c, roughness: 0.95, metalness: 0.05 }),
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.06;
    outer.receiveShadow = true;
    this.scene.add(outer);

    // ---- shared textures / materials ----
    this.feedTexture = new THREE.CanvasTexture(this.feedCanvas);
    this.feedTexture.colorSpace = THREE.SRGBColorSpace;
    this.feedTexture.generateMipmaps = false;
    this.feedTexture.minFilter = THREE.LinearFilter;
    this.feedTexture.magFilter = THREE.LinearFilter;
    this.feedTexture.userData.shared = true;

    this.cadSurfaceMat = new THREE.MeshStandardMaterial({
      color: 0x6ea9dc,
      metalness: 0.15,
      roughness: 0.62,
      polygonOffset: true,
      polygonOffsetFactor: 1.2,
      polygonOffsetUnits: 1.2,
    });
    this.cadLineMat = new THREE.LineBasicMaterial({ color: 0xc9ecff, transparent: true, opacity: 0.55 });
    this.flowMats = {
      power: new THREE.MeshBasicMaterial({ color: 0xffb020, toneMapped: false }),
      data: new THREE.MeshBasicMaterial({ color: 0x46ddff, toneMapped: false }),
      bus: new THREE.MeshBasicMaterial({ color: 0xc39bff, toneMapped: false }),
    };

    // ---- graph roots ----
    this.scene.add(this.assemblyRoot);
    this.assemblyRoot.add(this.baseRoot);
    this.panPivot.position.set(0, LAYOUT.panAxisY, 0);
    this.assemblyRoot.add(this.panPivot);
    this.tiltPivot.position.set(0, LAYOUT.tiltAxisLocalY, 0);
    this.panPivot.add(this.tiltPivot);
    this.scene.add(this.flowGroup);
    this.flowGroup.renderOrder = 5;
    this.buildCadAnnotations();
    this.scene.add(this.cadAnnotations);

    this.selectionHelper = new THREE.Box3Helper(new THREE.Box3(), 0x67e8ff);
    const selMat = this.selectionHelper.material as THREE.LineBasicMaterial;
    selMat.depthTest = false;
    selMat.transparent = true;
    selMat.opacity = 0.75;
    this.selectionHelper.renderOrder = 20;
    this.selectionHelper.visible = false;
    this.scene.add(this.selectionHelper);

    // ---- events ----
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.canvas.addEventListener('dblclick', this.onDoubleClick);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(this.container);
    this.resize();
    this.applyQuality();
  }

  // ------------------------------------------------------------------ lights
  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xbdd8ff, 0x1b2028, 0.55);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff2e0, 3.1);
    key.position.set(85, 135, 105);
    key.target.position.set(4, 28, 0);
    key.castShadow = true;
    const maxTex = this.renderer.capabilities.maxTextureSize;
    const shadowSize = window.innerWidth < 900 || maxTex < 4096 ? 1024 : 2048;
    key.shadow.mapSize.set(shadowSize, shadowSize);
    key.shadow.camera.left = -100;
    key.shadow.camera.right = 100;
    key.shadow.camera.top = 110;
    key.shadow.camera.bottom = -30;
    key.shadow.camera.near = 20;
    key.shadow.camera.far = 360;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.035;
    this.scene.add(key);
    this.scene.add(key.target);

    const fill = new THREE.DirectionalLight(0x7fb6ff, 1.15);
    fill.position.set(-120, 70, 60);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0x9fc8ff, 1.5);
    rim.position.set(-40, 90, -120);
    this.scene.add(rim);

    const warm = new THREE.PointLight(0xffb46a, 35, 120, 2);
    warm.position.set(30, 20, 26);
    this.scene.add(warm);
  }

  private applyQuality(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, this.width < 700 ? 2 : 1.75);
    this.renderer.setPixelRatio(dpr);
  }

  // ------------------------------------------------------------ build / rebuild
  setConfig(config: TurretConfig): void {
    this.config = { ...config };
    this.rebuild();
  }

  private tryBuild<T>(name: string, fn: () => T, fallback: T): T {
    try {
      return fn();
    } catch (err) {
      console.error(`[turret-scene] builder failed: ${name}`, err);
      return fallback;
    }
  }

  private rebuild(): void {
    const config = this.config;
    if (!config) return;
    const mats = this.mats;

    // tear down old assembly
    this.disposeCadMode();
    this.scene.remove(this.assemblyRoot);
    disposeSubtree(this.assemblyRoot);
    // reset pivots
    this.baseRoot = new THREE.Group();
    this.panPivot = new THREE.Group();
    this.panPivot.position.set(0, LAYOUT.panAxisY, 0);
    this.tiltPivot = new THREE.Group();
    this.tiltPivot.position.set(0, LAYOUT.tiltAxisLocalY, 0);
    this.assemblyRoot = new THREE.Group();
    this.assemblyRoot.name = 'TurretAssembly';
    this.baseRoot.name = 'StaticBase';
    this.panPivot.name = 'PanHead';
    this.tiltPivot.name = 'TiltCradle';
    this.assemblyRoot.add(this.baseRoot, this.panPivot);
    this.panPivot.add(this.tiltPivot);
    this.scene.add(this.assemblyRoot);

    this.componentObjects.clear();
    this.flows = [];
    this.explodeItems = [];
    this.anchorDefs = [];
    this.decals = [];
    this.flowGroup.clear();
    this.disposeFlowParticles();

    // ---------- static base ----------
    const mountingBase = this.tryBuild('mounting-base', () => buildMountingBase(mats), new THREE.Group());
    this.baseRoot.add(mountingBase);

    const panServo = this.tryBuild('pan-servo', () => buildPanServo(config.servos, mats), new THREE.Group());
    panServo.position.set(0, LAYOUT.panServoY, 0);
    this.baseRoot.add(panServo);
    this.explodeItems.push({ obj: panServo, base: panServo.position.clone(), offset: new THREE.Vector3(0, 5, 0) });

    // controller / interface (integrated adapter replaces separate controller)
    let controllerGroup: THREE.Group | null = null;
    let interfaceGroup: THREE.Group;
    if (config.servoInterface === 'esp32Adapter') {
      interfaceGroup = this.tryBuild('servo-interface', () => buildServoInterface('esp32Adapter', mats), new THREE.Group());
      interfaceGroup.position.set(...LAYOUT.combinedBoardPos);
      this.baseRoot.add(interfaceGroup);
      // integrated ESP32 also represents the controller component
      this.addAlias('controller', interfaceGroup);
    } else {
      controllerGroup = this.tryBuild('controller', () => buildController(config.controller, mats), new THREE.Group());
      controllerGroup.position.set(...LAYOUT.controllerPos);
      this.baseRoot.add(controllerGroup);
      interfaceGroup = this.tryBuild('servo-interface', () => buildServoInterface('adapter', mats), new THREE.Group());
      interfaceGroup.position.set(...LAYOUT.adapterPos);
      this.baseRoot.add(interfaceGroup);
      this.explodeItems.push({ obj: interfaceGroup, base: interfaceGroup.position.clone(), offset: new THREE.Vector3(0, 2, 14) });
    }
    if (controllerGroup) {
      this.explodeItems.push({ obj: controllerGroup, base: controllerGroup.position.clone(), offset: new THREE.Vector3(0, 0, 11) });
    }

    // computer (laptop/Pi/Jetson) on the operator desk
    const comp = this.tryBuild('computer', () => buildComputer(config.computer, mats), { group: new THREE.Group(), screenMesh: null, screenWidth: 0, screenHeight: 0 });
    comp.group.position.set(...LAYOUT.deskPos);
    comp.group.rotation.y = 0.26;
    this.baseRoot.add(comp.group);
    if (comp.screenMesh) this.attachFeedToScreen(comp.screenMesh);
    this.explodeItems.push({ obj: comp.group, base: comp.group.position.clone(), offset: new THREE.Vector3(15, 0, 9) });

    // power
    const power = this.tryBuild('power', () => buildPower(config.power, mats), new THREE.Group());
    power.position.set(...LAYOUT.psuPos);
    this.baseRoot.add(power);
    this.explodeItems.push({ obj: power, base: power.position.clone(), offset: new THREE.Vector3(13, 0, 6) });

    // safety station
    const safety = this.tryBuild('safety', () => buildSafety(mats), {
      cutoff: new THREE.Group(),
      estop: new THREE.Group(),
      goggles: new THREE.Group(),
    });
    safety.cutoff.position.set(...LAYOUT.cutoffPos);
    safety.estop.position.set(...LAYOUT.estopPos);
    safety.goggles.position.set(...LAYOUT.gogglesPos);
    this.baseRoot.add(safety.cutoff, safety.estop, safety.goggles);
    this.explodeItems.push(
      { obj: safety.cutoff, base: safety.cutoff.position.clone(), offset: new THREE.Vector3(2, 0, 12) },
      { obj: safety.estop, base: safety.estop.position.clone(), offset: new THREE.Vector3(2, 0, 12) },
      { obj: safety.goggles, base: safety.goggles.position.clone(), offset: new THREE.Vector3(0, 8, 10) },
    );
    const gogglesObj = safety.goggles;

    // ---------- pan head ----------
    const yoke = this.tryBuild('frame-yoke', () => buildFrameYoke(config.frame, mats), new THREE.Group());
    this.panPivot.add(yoke);

    const electronicsBox = this.tryBuild('electronics-box', () => buildElectronicsBox(mats), new THREE.Group());
    electronicsBox.position.set(...LAYOUT.electronicsBoxPos);
    this.panPivot.add(electronicsBox);
    this.explodeItems.push({ obj: electronicsBox, base: electronicsBox.position.clone(), offset: new THREE.Vector3(-12, 2, -4) });

    const tiltServo = this.tryBuild('tilt-servo', () => buildTiltServo(config.servos, mats), new THREE.Group());
    tiltServo.position.set(...LAYOUT.tiltServoPos);
    this.panPivot.add(tiltServo);
    this.explodeItems.push({ obj: tiltServo, base: tiltServo.position.clone(), offset: new THREE.Vector3(9, 0, 0) });

    // ---------- tilt cradle ----------
    const cradle = this.tryBuild('cradle', () => buildCradle(config.frame, mats), new THREE.Group());
    this.tiltPivot.add(cradle);

    const blaster = this.tryBuild('blaster', () => buildBlaster(config.blaster, mats), new THREE.Group());
    blaster.position.set(...LAYOUT.blasterPos);
    this.tiltPivot.add(blaster);
    this.explodeItems.push({ obj: blaster, base: blaster.position.clone(), offset: new THREE.Vector3(0, 4, 7) });

    const camera = this.tryBuild('camera', () => buildCamera(config.camera, mats), new THREE.Group());
    camera.position.set(...LAYOUT.cameraPos);
    this.tiltPivot.add(camera);
    this.explodeItems.push({ obj: camera, base: camera.position.clone(), offset: new THREE.Vector3(0, 9, 3) });

    this.explodeItems.push(
      { obj: this.panPivot, base: this.panPivot.position.clone(), offset: new THREE.Vector3(0, 13, 0) },
      { obj: this.tiltPivot, base: this.tiltPivot.position.clone(), offset: new THREE.Vector3(0, 7, 0) },
      { obj: cradle, base: cradle.position.clone(), offset: new THREE.Vector3(0, -1.5, 2.5) },
    );

    // ---------- wiring & flows ----------
    const wiring = this.tryBuild('wiring', () => buildWiring(mats, config), { staticGroup: new THREE.Group(), panGroup: new THREE.Group(), tiltGroup: new THREE.Group(), flows: [] });
    this.baseRoot.add(wiring.staticGroup);
    this.panPivot.add(wiring.panGroup);
    this.tiltPivot.add(wiring.tiltGroup);
    this.buildFlows(wiring.flows);

    // keep goggles referenced for label
    this.goggles = gogglesObj;

    // ---------- register components / labels / decals ----------
    this.assemblyRoot.updateMatrixWorld(true);
    this.panPivot.updateMatrixWorld(true);
    this.tiltPivot.updateMatrixWorld(true);
    this.collectComponents(this.assemblyRoot);
    // object-level registry for aliases that rely on nested group tags too
    this.selectionHelper.visible = false;
    this.applyVisibility();
    this.applyExplode();
    this.applyCadMode();
    this.buildAnchors();
    this.updateSelectionBox();
  }

  private goggles: THREE.Object3D | null = null;

  private addAlias(id: string, obj: THREE.Object3D): void {
    if (!this.componentObjects.has(id)) this.componentObjects.set(id, new Set());
    this.componentObjects.get(id)!.add(obj);
  }

  private collectComponents(root: THREE.Object3D): void {
    root.traverse((o) => {
      const id = o.userData?.componentId as string | undefined;
      if (id) {
        if (!this.componentObjects.has(id)) this.componentObjects.set(id, new Set());
        this.componentObjects.get(id)!.add(o);
      }
      if (o.userData?.isDecal) this.decals.push(o as THREE.Mesh);
      // shadows for all meshes
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        const transparent = mat && (mat as THREE.MeshStandardMaterial).transparent;
        mesh.castShadow = !transparent && !o.userData?.isDecal;
        mesh.receiveShadow = !o.userData?.isDecal;
        if (o.userData?.isDecal) mesh.raycast = () => undefined;
      }
    });
  }

  private attachFeedToScreen(screenMesh: THREE.Mesh): void {
    const mat = screenMesh.material as THREE.MeshStandardMaterial;
    if (!mat || !(mat as THREE.MeshStandardMaterial).isMaterial) return;
    mat.map = this.feedTexture;
    mat.emissiveMap = this.feedTexture;
    mat.color = new THREE.Color(0x050505);
    mat.emissive = new THREE.Color(0xffffff);
    mat.emissiveIntensity = 1.0;
    mat.roughness = 0.28;
    mat.metalness = 0.0;
    mat.needsUpdate = true;
    screenMesh.userData.isFeedScreen = true;
  }

  // ------------------------------------------------------------------ flows
  private disposeFlowParticles(): void {
    for (const child of [...this.flowGroup.children]) {
      this.flowGroup.remove(child);
    }
  }

  private buildFlows(defs: FlowDef[]): void {
    this.flows = [];
    for (const def of defs) {
      let curve: THREE.Curve<THREE.Vector3>;
      const pts = def.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      if (pts.length <= 2) curve = new THREE.LineCurve3(pts[0], pts[1] ?? pts[0]);
      else curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
      const parent = def.space === 'pan' ? this.panPivot : def.space === 'tilt' ? this.tiltPivot : this.scene;
      const mat = this.flowMats[def.kind] ?? this.flowMats.data;
      const count = Math.max(1, def.count ?? 6);
      const particles: THREE.Mesh[] = [];
      for (let i = 0; i < count; i++) {
        const p = new THREE.Mesh(this.flowGeo, mat);
        p.frustumCulled = false;
        p.renderOrder = 6;
        this.flowGroup.add(p);
        particles.push(p);
      }
      this.flows.push({ def, curve, parent, particles });
    }
  }

  private updateFlows(elapsed: number): void {
    for (const f of this.flows) {
      const visibleByKind = f.def.kind === 'power' ? this.showPowerFlow : this.showDataFlow;
      const hiddenByComp = f.def.componentId ? this.hidden.has(f.def.componentId) : false;
      const vis = visibleByKind && !hiddenByComp;
      const n = f.particles.length;
      for (let i = 0; i < n; i++) {
        const p = f.particles[i];
        p.visible = vis;
        if (!vis) continue;
        const speed = f.def.speed ?? 0.15;
        let t = (elapsed * speed + i / n) % 1;
        if (t < 0) t += 1;
        f.curve.getPointAt(t, this.tempV);
        if (f.parent !== this.scene) f.parent.localToWorld(this.tempV);
        p.position.copy(this.tempV);
        // slight pulse
        const s = 0.8 + 0.35 * Math.sin((elapsed * 6 + i * 1.7) % (Math.PI * 2));
        p.scale.setScalar(s);
      }
    }
  }

  // ------------------------------------------------------------------ public controls
  setHidden(hidden: Set<string>): void {
    this.hidden = new Set(hidden);
    this.applyVisibility();
    this.updateSelectionBox();
  }

  private applyVisibility(): void {
    this.assemblyRoot.traverse((o) => {
      const id = o.userData?.componentId as string | undefined;
      if (id) o.visible = !this.hidden.has(id);
    });
    for (const d of this.decals) {
      if (this.cadMode) d.visible = false;
    }
    // integrated controller alias should not override interface visibility:
    // applyVisibility sets each tagged root explicitly; alias entries share the same object.
    if (this.selected && this.hidden.has(this.selected)) {
      if (this.selectionHelper) this.selectionHelper.visible = false;
    }
  }

  setShowPowerFlow(v: boolean): void {
    this.showPowerFlow = v;
  }

  setShowDataFlow(v: boolean): void {
    this.showDataFlow = v;
  }

  setAutoRotate(v: boolean): void {
    this.autoRotate = v;
    this.controls.autoRotate = v;
    this.controls.autoRotateSpeed = 0.85;
  }

  setExploded(v: number): void {
    this.explodeTarget = THREE.MathUtils.clamp(v, 0, 1);
  }

  private applyExplode(): void {
    for (const it of this.explodeItems) {
      it.obj.position.copy(it.base).addScaledVector(it.offset, this.explodeAmount);
    }
  }

  setPose(panDeg: number, tiltDeg: number): void {
    this.panDeg = panDeg;
    this.tiltDeg = tiltDeg;
    this.panPivot.rotation.y = THREE.MathUtils.degToRad(panDeg);
    this.tiltPivot.rotation.x = -THREE.MathUtils.degToRad(tiltDeg);
  }

  setSelected(id: string | null): void {
    this.selected = id;
    this.updateSelectionBox();
  }

  private updateSelectionBox(): void {
    if (!this.selected) {
      this.selectionHelper.visible = false;
      return;
    }
    const objs = this.componentObjects.get(this.selected);
    if (!objs || objs.size === 0 || this.hidden.has(this.selected)) {
      this.selectionHelper.visible = false;
      return;
    }
    this.assemblyRoot.updateMatrixWorld(true);
    const box = new THREE.Box3();
    for (const o of objs) {
      let vis = true;
      let p: THREE.Object3D | null = o;
      while (p) {
        const cid = p.userData?.componentId as string | undefined;
        if (cid && this.hidden.has(cid)) { vis = false; break; }
        p = p.parent;
      }
      if (!vis) continue;
      const b = new THREE.Box3().setFromObject(o);
      if (!b.isEmpty()) box.union(b);
    }
    if (box.isEmpty()) {
      this.selectionHelper.visible = false;
      return;
    }
    box.expandByScalar(0.8);
    this.selectionHelper.box.copy(box);
    this.selectionHelper.visible = true;
    this.selectionHelper.updateMatrixWorld(true);
  }

  private componentBBox(id: string): THREE.Box3 | null {
    const objs = this.componentObjects.get(id);
    if (!objs || objs.size === 0) return null;
    this.assemblyRoot.updateMatrixWorld(true);
    const box = new THREE.Box3();
    for (const o of objs) {
      const b = new THREE.Box3().setFromObject(o);
      if (!b.isEmpty()) box.union(b);
    }
    return box.isEmpty() ? null : box;
  }

  focusComponent(id: string): void {
    const box = this.componentBBox(id);
    if (!box) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(size.length() * 0.5, 2.2);
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const aspect = Math.max(0.3, this.camera.aspect);
    const hFov = 2 * Math.atan(Math.tan(fov / 2) * aspect);
    const dist = Math.max((radius / Math.sin(fov / 2)) * 1.12, (radius / Math.sin(hFov / 2)) * 1.05, 22);
    // consistent inspection direction blended with current view direction
    const curDir = this.camera.position.clone().sub(this.controls.target).normalize();
    const niceDir = new THREE.Vector3(0.56, 0.38, 0.74).normalize();
    const dir = curDir.clone().lerp(niceDir, 0.55).normalize();
    if (dir.y < 0.12) dir.y = 0.18;
    dir.normalize();
    const toPos = center.clone().addScaledVector(dir, dist);
    toPos.y = Math.max(toPos.y, 3.5);
    this.startTween(toPos, center, 0.8);
  }

  resetView(): void {
    const def = this.defaultView();
    this.startTween(def.pos, def.target, 0.9);
  }

  private defaultView(): { pos: THREE.Vector3; target: THREE.Vector3; fov: number } {
    const aspect = this.width / Math.max(1, this.height);
    const fov = aspect < 0.72 ? 46 : aspect < 0.95 ? 40 : 34;
    const target = new THREE.Vector3(10, 33, 3);
    const vFov = THREE.MathUtils.degToRad(fov);
    const distV = (94 / 2 / Math.tan(vFov / 2)) * 1.04;
    const distH = (126 / 2 / (Math.tan(vFov / 2) * aspect)) * 1.02;
    const dist = Math.max(distV, distH, 120) + 8;
    const dir = new THREE.Vector3(0.6, 0.43, 0.75).normalize();
    return { pos: target.clone().addScaledVector(dir, dist), target, fov };
  }

  private startTween(toPos: THREE.Vector3, toTarget: THREE.Vector3, dur: number): void {
    this.tween = {
      fromPos: this.camera.position.clone(),
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget,
      t: 0,
      dur,
    };
    this.controls.enabled = false;
  }

  // ------------------------------------------------------------------ CAD mode
  private buildCadAnnotations(): void {
    this.cadAnnotations.clear();
    const lineMat = new THREE.LineBasicMaterial({ color: 0x66c8ff, transparent: true, opacity: 0.9, depthTest: false, toneMapped: false });
    const segs: number[] = [];
    const addLine = (a: [number, number, number], b: [number, number, number]) => {
      segs.push(...a, ...b);
    };
    const addTicks = (axis: 'y' | 'x' | 'z', fixed: [number, number, number], from: number, to: number, tick = 3) => {
      if (axis === 'y') {
        addLine([fixed[0] - tick, fixed[1], fixed[2]], [fixed[0] + tick, fixed[1], fixed[2]]);
        addLine([fixed[0] - tick, fixed[2], fixed[2]], [fixed[0] + tick, fixed[2], fixed[2]]);
      }
    };
    void addTicks;
    // overall height 745 mm at left side
    addLine([-52, 0.2, 24], [-52, 74.5, 24]);
    addLine([-55, 0.2, 24], [-49, 0.2, 24]);
    addLine([-55, 74.5, 24], [-49, 74.5, 24]);
    // pan axis height 425
    addLine([-26, 0.2, -30], [-26, 42.5, -30]);
    addLine([-29, 0.2, -30], [-23, 0.2, -30]);
    addLine([-29, 42.5, -30], [-23, 42.5, -30]);
    // tilt axis height 605
    addLine([26, 0.2, -32], [26, 60.5, -32]);
    addLine([23, 0.2, -32], [29, 0.2, -32]);
    addLine([23, 60.5, -32], [29, 60.5, -32]);
    // footprint 800 across x at z=+46
    addLine([-40, 0.2, 46], [40, 0.2, 46]);
    addLine([-40, 0.2, 43], [-40, 0.2, 49]);
    addLine([40, 0.2, 43], [40, 0.2, 49]);
    // camera height 735
    addLine([52, 0.2, 40], [52, 73.5, 40]);
    addLine([49, 0.2, 40], [55, 0.2, 40]);
    addLine([49, 73.5, 40], [55, 73.5, 40]);
    // label leader lines
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
    const lines = new THREE.LineSegments(geo, lineMat);
    lines.renderOrder = 25;
    this.cadAnnotations.add(lines);
    const labels: Array<[string, number, number, number, number?]> = [
      ['745 mm', -60, 38, 24, 22],
      ['425 pan axis', -35, 22, -30, 26],
      ['605 tilt axis', 37, 31, -32, 26],
      ['Ø 800 tripod footprint', 0, 3, 50, 48],
      ['735 camera', 64, 38, 40, 22],
    ];
    for (const [text, x, y, z, w] of labels) {
      const sp = makeSpriteLabel(text, w ?? 22, (w ?? 22) * 0.26);
      sp.position.set(x, y, z);
      this.cadAnnotations.add(sp);
    }
    this.cadAnnotations.visible = false;
  }

  setCadMode(on: boolean): void {
    if (this.cadMode === on) return;
    this.cadMode = on;
    this.applyCadMode();
  }

  private applyCadMode(): void {
    const on = this.cadMode;
    this.scene.background = new THREE.Color(on ? '#06111d' : '#070b10');
    (this.scene.fog as THREE.Fog).color.set(on ? '#06111d' : '#070b10');
    this.floorMat.map = on ? this.floorCadTex : this.floorStudioTex;
    this.floorMat.color.set(on ? 0x9bc9ff : 0xffffff);
    this.floorMat.roughness = on ? 0.95 : 0.82;
    this.floorMat.metalness = on ? 0.0 : 0.12;
    this.floorMat.needsUpdate = true;
    this.scene.environmentIntensity = on ? 0.15 : 0.62;
    this.cadAnnotations.visible = on;

    for (const d of this.decals) d.visible = !on;

    if (on) {
      // override materials + add edge lines
      this.assemblyRoot.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;
        if (mesh.userData?.cadEdge) return;
        if (!this.cadOriginal.has(mesh)) this.cadOriginal.set(mesh, mesh.material);
        if (mesh !== o || (mesh.userData?.isFeedScreen && on)) {
          // feed screens also become blueprint surfaces
        }
        mesh.material = this.cadSurfaceMat;
        const g = mesh.geometry;
        const pos = g.getAttribute('position');
        if (!pos || pos.count < 4) return;
        g.computeBoundingSphere();
        if ((g.boundingSphere?.radius ?? 0) < 0.42) return;
        let edges = this.cadEdgeCache.get(g.uuid);
        if (!edges) {
          edges = new THREE.EdgesGeometry(g, 34);
          this.cadEdgeCache.set(g.uuid, edges);
        }
        if (edges.getAttribute('position') && (edges.getAttribute('position').count as number) > 0) {
          const ls = new THREE.LineSegments(edges, this.cadLineMat);
          ls.userData.cadEdge = true;
          ls.raycast = () => undefined;
          ls.renderOrder = 3;
          mesh.add(ls);
          this.cadEdges.push(ls);
        }
      });
    } else {
      this.disposeCadMode();
    }
    this.applyVisibility();
    for (const d of this.decals) d.visible = !on;
    this.updateSelectionBox();
  }

  private disposeCadMode(): void {
    for (const ls of this.cadEdges) {
      if (ls.parent) ls.parent.remove(ls);
    }
    this.cadEdges = [];
    for (const [mesh, orig] of this.cadOriginal) {
      mesh.material = orig;
    }
    this.cadOriginal.clear();
  }

  // ------------------------------------------------------------------ anchors/labels
  private subLabel(key: ConfigKey): string {
    if (!this.config) return '';
    return getOption(key, this.config[key]).shortName;
  }

  private buildAnchors(): void {
    const c = this.config!;
    const panPivot = this.panPivot;
    const tiltPivot = this.tiltPivot;
    const desk = new THREE.Vector3(...LAYOUT.deskPos);
    const deskRot = 0.26;
    const deskScreenTop = new THREE.Vector3(0, 43.5, -7.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), deskRot).add(desk);
    const controllerSub = c.servoInterface === 'esp32Adapter' ? 'integrated in ESP32 adapter' : this.subLabel('controller');
    const isCombined = c.servoInterface === 'esp32Adapter';
    this.anchorDefs = [
      {
        id: 'camera',
        text: 'Camera',
        sub: this.subLabel('camera'),
        componentId: 'camera',
        get: () => tiltPivot.localToWorld(new THREE.Vector3(0, 13.2, 6.5)),
      },
      {
        id: 'blaster',
        text: 'Inert prop',
        sub: this.subLabel('blaster'),
        componentId: 'blaster',
        get: () => tiltPivot.localToWorld(new THREE.Vector3(0, 7.6, 13.5)),
      },
      {
        id: 'tilt-servo',
        text: 'Tilt servo',
        sub: this.subLabel('servos'),
        componentId: 'servo-tilt',
        get: () => panPivot.localToWorld(new THREE.Vector3(19.5, 21.8, 0)),
      },
      {
        id: 'pan-servo',
        text: 'Pan servo',
        sub: 'ID 1 · under turntable',
        componentId: 'servo-pan',
        get: () => new THREE.Vector3(4.2, 37.2, 2.6),
      },
      {
        id: 'controller',
        text: 'Controller',
        sub: controllerSub,
        componentId: 'controller',
        get: () => new THREE.Vector3(isCombined ? 6.2 : 3.6, isCombined ? 18.5 : 14.0, 8.4),
      },
      {
        id: 'interface',
        text: 'Servo interface',
        sub: this.subLabel('servoInterface'),
        componentId: 'servo-interface',
        get: () => new THREE.Vector3(isCombined ? 6.0 : 4.0, isCombined ? 25.5 : 28.2, 8.4),
      },
      {
        id: 'power',
        text: 'Power supply',
        sub: this.subLabel('power'),
        componentId: 'power',
        get: () => new THREE.Vector3(LAYOUT.psuPos[0] - 4, 12.4, LAYOUT.psuPos[2] + 2),
      },
      {
        id: 'computer',
        text: 'Vision host',
        sub: this.subLabel('computer'),
        componentId: 'computer',
        get: () => deskScreenTop.clone(),
      },
      {
        id: 'electrobox',
        text: 'Enclosure',
        sub: 'bus hub / power distribution',
        componentId: 'electronics-box',
        get: () => panPivot.localToWorld(new THREE.Vector3(-22.5, 18.2, -1)),
      },
      {
        id: 'estop',
        text: 'E-stop',
        sub: 'latching mushroom',
        componentId: 'safety-estop',
        get: () => new THREE.Vector3(14.6, 19.6, 8.2),
      },
      {
        id: 'cutoff',
        text: 'Cutoff + fuse',
        sub: 'inline servo-rail isolation',
        componentId: 'safety-cutoff',
        get: () => new THREE.Vector3(15.6, 27.0, 7.6),
      },
      {
        id: 'base',
        text: 'Tripod base',
        sub: 'bolted steel mount',
        componentId: 'mounting-base',
        get: () => new THREE.Vector3(-18, 13, 20),
      },
    ];
    void this.goggles;
  }

  private emitAnchors(): void {
    if (!this.callbacks.onAnchors) return;
    this.scene.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    const rect = { w: this.width, h: this.height };
    const out: LabelAnchor[] = [];
    for (const a of this.anchorDefs) {
      const world = a.get();
      const v = world.clone().project(this.camera);
      const x = (v.x * 0.5 + 0.5) * rect.w;
      const y = (-v.y * 0.5 + 0.5) * rect.h;
      let compHidden = this.hidden.has(a.componentId);
      // controller label hidden when merged? shown as integrated alias; keep visible only if not hidden
      if (a.componentId === 'controller' && this.config?.servoInterface === 'esp32Adapter') {
        compHidden = this.hidden.has('servo-interface');
      }
      const visible = !compHidden && v.z > -1 && v.z < 1 && x > -30 && x < rect.w + 30 && y > 10 && y < rect.h + 20;
      out.push({ id: a.id, text: a.text, sub: a.sub, componentId: a.componentId, x, y, visible });
    }
    this.callbacks.onAnchors(out);
  }

  // ------------------------------------------------------------------ pointer events
  private pickAt(clientX: number, clientY: number): string | null {
    const r = this.canvas.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    this.pointerNdc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.assemblyRoot.children, true);
    for (const hit of hits) {
      const obj = hit.object;
      // ignore hidden
      let visible = true;
      let p: THREE.Object3D | null = obj;
      while (p) {
        if (!p.visible) { visible = false; break; }
        p = p.parent;
      }
      if (!visible) continue;
      if (obj.userData?.isDecal || obj.userData?.cadEdge) continue;
      // nearest tagged ancestor
      p = obj;
      while (p) {
        const id = p.userData?.componentId as string | undefined;
        if (id) return id;
        p = p.parent;
      }
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDown = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (this.tween) {
      this.tween = null;
      this.controls.enabled = true;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    const dx = e.clientX - this.pointerDown.x;
    const dy = e.clientY - this.pointerDown.y;
    const dt = performance.now() - this.pointerDown.t;
    if (dx * dx + dy * dy < 36 && dt < 480) {
      const id = this.pickAt(e.clientX, e.clientY);
      this.selected = id;
      this.callbacks.onSelect?.(id);
      this.updateSelectionBox();
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (e.buttons !== 0) return;
    const now = performance.now();
    if (now - this.lastHoverAt < 70) return;
    this.lastHoverAt = now;
    const id = this.pickAt(e.clientX, e.clientY);
    if (id !== this.hoverId) {
      this.hoverId = id;
      this.canvas.style.cursor = id ? 'pointer' : 'grab';
    }
    const r = this.canvas.getBoundingClientRect();
    this.callbacks.onHover?.(id, e.clientX - r.left, e.clientY - r.top);
  };

  private onPointerLeave = (): void => {
    if (this.hoverId !== null) {
      this.hoverId = null;
      this.callbacks.onHover?.(null, 0, 0);
    }
  };

  private onDoubleClick = (e: MouseEvent): void => {
    const id = this.pickAt(e.clientX, e.clientY);
    if (id) {
      this.selected = id;
      this.callbacks.onSelect?.(id);
      this.updateSelectionBox();
      this.focusComponent(id);
    }
  };

  // ------------------------------------------------------------------ frame loop
  resize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.applyQuality();
    if (!this.firstFitDone) {
      this.firstFitDone = true;
      const def = this.defaultView();
      this.camera.fov = def.fov;
      this.camera.position.copy(def.pos);
      this.controls.target.copy(def.target);
      this.camera.updateProjectionMatrix();
      this.controls.update();
    } else {
      this.camera.updateProjectionMatrix();
    }
  }

  frame(dt: number, elapsed: number): void {
    if (this.disposed) return;
    this.elapsed = elapsed;
    const clampedDt = Math.min(Math.max(dt, 0.0001), 0.1);

    // tween camera
    if (this.tween) {
      this.tween.t += clampedDt / this.tween.dur;
      const k = Math.min(1, this.tween.t);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.camera.position.lerpVectors(this.tween.fromPos, this.tween.toPos, e);
      this.controls.target.lerpVectors(this.tween.fromTarget, this.tween.toTarget, e);
      if (k >= 1) {
        this.tween = null;
        this.controls.enabled = true;
        // keep final fov maybe from default view not needed
      }
    }
    this.controls.autoRotate = this.autoRotate && !this.tween;
    this.controls.update();

    // explode easing
    if (Math.abs(this.explodeTarget - this.explodeAmount) > 0.0005) {
      this.explodeAmount += (this.explodeTarget - this.explodeAmount) * Math.min(1, clampedDt * 7);
      if (Math.abs(this.explodeTarget - this.explodeAmount) < 0.0008) this.explodeAmount = this.explodeTarget;
      this.applyExplode();
      this.updateSelectionBox();
    }

    // feed canvas texture upload (~12 Hz)
    this.feedTimer += clampedDt;
    if (this.feedTimer >= 0.08) {
      this.feedTimer = 0;
      this.feedTexture.needsUpdate = true;
    }

    this.scene.updateMatrixWorld(true);
    this.updateFlows(this.elapsed);

    // selection box refresh (follows rotating parts)
    this.selectionBoxTimer += clampedDt;
    if (this.selectionHelper.visible && this.selectionBoxTimer > 0.12) {
      this.selectionBoxTimer = 0;
      this.updateSelectionBox();
    }

    this.renderer.render(this.scene, this.camera);

    // stats
    const instFps = 1 / clampedDt;
    this.fpsSmoothed += (Math.min(instFps, 120) - this.fpsSmoothed) * 0.08;
    this.statsTimer += clampedDt;
    if (this.statsTimer >= 0.45) {
      this.statsTimer = 0;
      const info = this.renderer.info;
      this.lastStats = {
        fps: Math.round(this.fpsSmoothed),
        triangles: info.render.triangles,
        calls: info.render.calls,
        meshes: info.render.calls,
      };
      this.callbacks.onStats?.(this.lastStats);
    }
    this.anchorTimer += clampedDt;
    if (this.anchorTimer >= 0.1) {
      this.anchorTimer = 0;
      this.emitAnchors();
    }
  }

  getStats(): SceneStats {
    return this.lastStats;
  }

  // ------------------------------------------------------------------ export
  exportGLB(filename = 'nerf-turret-assembly.glb'): void {
    this.assemblyRoot.updateMatrixWorld(true);
    const exportRoot = this.assemblyRoot.clone(true);
    // strip helper line children (cad edges) from export copy
    const toRemove: THREE.Object3D[] = [];
    exportRoot.traverse((o) => {
      if (o.userData?.cadEdge) toRemove.push(o);
    });
    toRemove.forEach((o) => o.parent?.remove(o));
    // If CAD mode is active, meshes in the live scene are overridden with the
    // blueprint surface material. Restore the original materials on the export
    // copy (paired by traversal order) so GLB stays a normally shaded assembly.
    if (this.cadOriginal.size > 0) {
      const sourceMeshes: THREE.Mesh[] = [];
      this.assemblyRoot.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) sourceMeshes.push(o as THREE.Mesh);
      });
      const copyMeshes: THREE.Mesh[] = [];
      exportRoot.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) copyMeshes.push(o as THREE.Mesh);
      });
      if (sourceMeshes.length === copyMeshes.length) {
        for (let i = 0; i < sourceMeshes.length; i++) {
          const orig = this.cadOriginal.get(sourceMeshes[i]);
          if (orig) copyMeshes[i].material = orig;
        }
      }
    }
    const exporter = new GLTFExporter();
    exporter.parse(
      exportRoot,
      (result) => {
        const blob = result instanceof ArrayBuffer ? new Blob([result], { type: 'model/gltf-binary' }) : new Blob([JSON.stringify(result)], { type: 'application/json' });
        downloadBlob(blob, filename);
      },
      (err) => {
        console.error('GLB export failed', err);
      },
      { binary: true, onlyVisible: true },
    );
  }

  exportSTL(filename = 'nerf-turret-assembly.stl'): void {
    this.assemblyRoot.updateMatrixWorld(true);
    try {
      const exporter = new STLExporter();
      const result = exporter.parse(this.assemblyRoot, { binary: true });
      const blob = new Blob([result as unknown as BlobPart], { type: 'model/stl' });
      downloadBlob(blob, filename);
    } catch (err) {
      console.error('STL export failed', err);
    }
  }

  // ------------------------------------------------------------------ cleanup
  dispose(): void {
    this.disposed = true;
    this.resizeObs.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('dblclick', this.onDoubleClick);
    this.disposeCadMode();
    this.scene.remove(this.assemblyRoot);
    disposeSubtree(this.assemblyRoot);
    disposeSubtree(this.cadAnnotations);
    this.flowGeo.dispose();
    Object.values(this.flowMats).forEach((m) => m.dispose());
    this.floorStudioTex.dispose();
    this.floorCadTex.dispose();
    this.feedTexture.dispose();
    this.cadSurfaceMat.dispose();
    this.cadLineMat.dispose();
    this.cadEdgeCache.forEach((e) => e.dispose());
    this.controls.dispose();
    this.envTexture?.dispose();
    this.renderer.dispose();
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
