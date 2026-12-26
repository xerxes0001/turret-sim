import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type Vec3 = [number, number, number];
export interface TransformOpts {
  pos?: Vec3;
  rot?: Vec3;
  name?: string;
}
export type Axis = '+x' | '-x' | '+y' | '-y' | '+z' | '-z';

/** Tag an Object3D as a selectable / hideable component. Nearest tagged ancestor wins. */
export function tag<T extends THREE.Object3D>(obj: T, componentId: string): T {
  obj.userData.componentId = componentId;
  return obj;
}

export function applyTransform(obj: THREE.Object3D, opts: TransformOpts = {}): THREE.Object3D {
  if (opts.pos) obj.position.set(...opts.pos);
  if (opts.rot) obj.rotation.set(...opts.rot);
  if (opts.name) obj.name = opts.name;
  return obj;
}

export function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  opts: TransformOpts = {},
): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  applyTransform(m, opts);
  return m;
}

/** Rounded box (bevelled edges) — radius is clamped to 45% of the shortest edge. */
export function rbox(
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  radius = 0.12,
  opts: TransformOpts = {},
): THREE.Mesh {
  const r = Math.max(0.001, Math.min(radius, Math.min(w, h, d) * 0.44));
  const geo = new RoundedBoxGeometry(w, h, d, 3, r);
  return mesh(geo, material, opts);
}

/** Box with crisp edges (cheaper, good for PCBs, plates and internal parts). */
export function box(w: number, h: number, d: number, material: THREE.Material, opts: TransformOpts = {}): THREE.Mesh {
  return mesh(new THREE.BoxGeometry(w, h, d), material, opts);
}

/** Cylinder aligned to local Y by default; supply rot to change axis. */
export function cyl(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  material: THREE.Material,
  opts: TransformOpts & { segments?: number; open?: boolean } = {},
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, opts.segments ?? 28, 1, opts.open ?? false);
  return mesh(geo, material, opts);
}

export function sphere(
  radius: number,
  material: THREE.Material,
  opts: TransformOpts & { segments?: number; widthSegments?: number; heightSegments?: number } = {},
): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius, opts.widthSegments ?? opts.segments ?? 28, opts.heightSegments ?? opts.segments ?? 18);
  return mesh(geo, material, opts);
}

export function torus(
  radius: number,
  tubeRadius: number,
  material: THREE.Material,
  opts: TransformOpts & { radialSegments?: number; tubularSegments?: number; arc?: number } = {},
): THREE.Mesh {
  const geo = new THREE.TorusGeometry(
    radius,
    tubeRadius,
    opts.radialSegments ?? 14,
    opts.tubularSegments ?? 36,
    opts.arc ?? Math.PI * 2,
  );
  return mesh(geo, material, opts);
}

/** Bezier / Catmull-Rom cable along points (cm). Uses a smooth spline when >2 points. */
export function tube(
  points: Vec3[],
  radius: number,
  material: THREE.Material,
  opts: { tubularSegments?: number; radialSegments?: number; closed?: boolean; tension?: number; name?: string } = {},
): THREE.Mesh {
  const vecs = points.map((p) => new THREE.Vector3(...p));
  let curve: THREE.Curve<THREE.Vector3>;
  if (vecs.length === 2) {
    curve = new THREE.LineCurve3(vecs[0], vecs[1]);
  } else {
    curve = new THREE.CatmullRomCurve3(vecs, opts.closed ?? false, 'catmullrom', opts.tension ?? 0.45);
  }
  const segs = opts.tubularSegments ?? Math.max(24, points.length * 14);
  const geo = new THREE.TubeGeometry(curve, segs, radius, opts.radialSegments ?? 8, opts.closed ?? false);
  const m = new THREE.Mesh(geo, material);
  if (opts.name) m.name = opts.name;
  return m;
}

/** Sample a smooth curve through points — used for flow particles and wire helpers. */
export function sampleCurve(points: Vec3[], samples = 80): THREE.Vector3[] {
  const vecs = points.map((p) => new THREE.Vector3(...p));
  const curve =
    vecs.length === 2
      ? new THREE.LineCurve3(vecs[0], vecs[1])
      : new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.45);
  return curve.getPoints(samples);
}

export function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  const rr = Math.min(r, w / 2, h / 2);
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rr);
  s.lineTo(x + w, y + h - rr);
  s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  s.lineTo(x + rr, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - rr);
  s.lineTo(x, y + rr);
  s.quadraticCurveTo(x, y, x + rr, y);
  return s;
}

/** Extruded 2D shape centred on z = 0, depth along +Z (before rotation). */
export function extrude(
  shape: THREE.Shape,
  depth: number,
  material: THREE.Material,
  opts: TransformOpts & { bevel?: number; bevelSegments?: number; curveSegments?: number } = {},
): THREE.Mesh {
  const bevel = opts.bevel ?? Math.min(0.12, depth * 0.2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: opts.bevelSegments ?? 2,
    curveSegments: opts.curveSegments ?? 10,
  });
  geo.translate(0, 0, -depth / 2);
  return mesh(geo, material, opts);
}

export function extrudeRoundedRect(
  w: number,
  h: number,
  r: number,
  depth: number,
  material: THREE.Material,
  opts: TransformOpts & { bevel?: number } = {},
): THREE.Mesh {
  return extrude(roundedRectShape(w, h, r), depth, material, opts);
}

/** Small lathe-turned cup / dome / ring helper. Points are [radius, y] pairs from bottom to top. */
export function lathe(points: Array<[number, number]>, material: THREE.Material, opts: TransformOpts & { segments?: number } = {}): THREE.Mesh {
  const geo = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), opts.segments ?? 28);
  return mesh(geo, material, opts);
}

export interface LabelOpts {
  width: number;
  height: number;
  fontSize?: number;
  weight?: number;
  color?: string;
  bg?: string;
  border?: string;
  font?: 'sans' | 'mono';
  pos?: Vec3;
  rot?: Vec3;
  texWidth?: number;
  opacity?: number;
  align?: CanvasTextAlign;
}

/**
 * Flat printed label / decal plane facing +Z by default. Uses its own canvas texture material
 * (marked userData.ownMaterial so scene disposal cleans it up).
 */
export function labelPlane(text: string, opts: LabelOpts): THREE.Mesh {
  const texWidth = opts.texWidth ?? 512;
  const texHeight = Math.max(32, Math.round((texWidth * opts.height) / opts.width));
  const canvas = document.createElement('canvas');
  canvas.width = texWidth;
  canvas.height = texHeight;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, texWidth, texHeight);
    if (opts.bg) {
      const r = Math.min(22, texHeight * 0.16);
      ctx.fillStyle = opts.bg;
      ctx.beginPath();
      ctx.roundRect(2, 2, texWidth - 4, texHeight - 4, r);
      ctx.fill();
    }
    if (opts.border) {
      ctx.strokeStyle = opts.border;
      ctx.lineWidth = Math.max(3, texHeight * 0.035);
      ctx.beginPath();
      ctx.roundRect(5, 5, texWidth - 10, texHeight - 10, Math.min(18, texHeight * 0.14));
      ctx.stroke();
    }
    const lines = text.split('\n');
    const fontPx = opts.fontSize ?? Math.round(texHeight * 0.52);
    const family = opts.font === 'mono' ? '"DejaVu Sans Mono", "Courier New", monospace' : '"DejaVu Sans", "Arial Narrow", Arial, sans-serif';
    ctx.font = `${opts.weight ?? 700} ${fontPx}px ${family}`;
    ctx.fillStyle = opts.color ?? '#f1f5f9';
    ctx.textBaseline = 'middle';
    ctx.textAlign = opts.align ?? 'center';
    const x = ctx.textAlign === 'left' ? 22 : ctx.textAlign === 'right' ? texWidth - 22 : texWidth / 2;
    const lineH = fontPx * 1.12;
    const startY = texHeight / 2 - ((lines.length - 1) * lineH) / 2;
    lines.forEach((ln, i) => ctx.fillText(ln, x, startY + i * lineH));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: opts.opacity ?? 1,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    toneMapped: false,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(opts.width, opts.height), mat);
  m.userData.ownMaterial = true;
  m.userData.isDecal = true;
  if (opts.pos) m.position.set(...opts.pos);
  if (opts.rot) m.rotation.set(...opts.rot);
  m.renderOrder = 2;
  return m;
}

const AXIS_ROT: Record<Axis, Vec3> = {
  '+x': [0, 0, -Math.PI / 2],
  '-x': [0, 0, Math.PI / 2],
  '+y': [0, 0, 0],
  '-y': [Math.PI, 0, 0],
  '+z': [Math.PI / 2, 0, 0],
  '-z': [-Math.PI / 2, 0, 0],
};

/**
 * Adds a low-poly socket-head cap screw with its head sitting at (x,y,z) and
 * the shaft pointing away along `axis` (default '+z', i.e. into the surface).
 * Only two meshes per screw to keep draw calls low.
 */
export function addScrew(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  opts: {
    axis?: Axis;
    size?: number;
    headMat?: THREE.Material;
    shaftMat?: THREE.Material;
    socket?: boolean;
  } = {},
): THREE.Group {
  const s = opts.size ?? 0.34;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const rot = AXIS_ROT[opts.axis ?? '+z'];
  g.rotation.set(...rot);
  const headMatFinal = opts.headMat ?? DEFAULT_SCREW_MAT;
  const shaftMatFinal = opts.shaftMat ?? headMatFinal;
  // Default materials are late-bound in case callers don't pass materials; builders pass mats.darkSteel.
  const headGeo = new THREE.CylinderGeometry(s, s * 0.95, s * 0.5, opts.socket === false ? 6 : 12);
  const head = new THREE.Mesh(headGeo, headMatFinal);
  head.position.y = -s * 0.25;
  g.add(head);
  const shaftGeo = new THREE.CylinderGeometry(s * 0.42, s * 0.42, s * 2.2, 6);
  const shaft = new THREE.Mesh(shaftGeo, shaftMatFinal);
  shaft.position.y = s * 1.1;
  g.add(shaft);
  parent.add(g);
  return g;
}

/** Late-bound fallback screw material, replaced by builders via setDefaultScrewMaterials. */
let DEFAULT_SCREW_MAT: THREE.Material = new THREE.MeshStandardMaterial({ color: 0x3c4249, metalness: 0.9, roughness: 0.35 });
export function setDefaultScrewMaterial(mat: THREE.Material): void {
  DEFAULT_SCREW_MAT = mat;
}

/** Hex bolt with washer. */
export function addBolt(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  opts: {
    axis?: Axis;
    size?: number;
    mat?: THREE.Material;
    washerMat?: THREE.Material;
    shaft?: boolean;
  } = {},
): THREE.Group {
  const s = opts.size ?? 0.42;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.set(...AXIS_ROT[opts.axis ?? '+z']);
  const mat = opts.mat ?? DEFAULT_SCREW_MAT;
  const washer = new THREE.Mesh(new THREE.CylinderGeometry(s * 1.25, s * 1.25, s * 0.16, 16), opts.washerMat ?? mat);
  washer.position.y = -s * 0.05;
  g.add(washer);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(s, s, s * 0.62, 6), mat);
  head.position.y = -s * 0.36;
  g.add(head);
  if (opts.shaft !== false) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.42, s * 0.42, s * 2.4, 6), mat);
    shaft.position.y = s * 0.9;
    g.add(shaft);
  }
  parent.add(g);
  return g;
}

/** Hex nut (low poly). */
export function addNut(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  opts: { axis?: Axis; size?: number; mat?: THREE.Material } = {},
): THREE.Mesh {
  const s = opts.size ?? 0.38;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(s, s, s * 0.5, 6), opts.mat ?? DEFAULT_SCREW_MAT);
  m.position.set(x, y, z);
  m.rotation.set(...AXIS_ROT[opts.axis ?? '+z']);
  parent.add(m);
  return m;
}

/** Extruded gear / sprocket shape (for servo horns, bearings, knobs). */
export function gearShape(teeth: number, rOuter: number, rInner: number, hole = 0): THREE.Shape {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.26;
    const a2 = a0 + step * 0.5;
    const a3 = a0 + step * 0.76;
    const p = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
    const pts: Array<[number, number]> = [p(a0, rInner), p(a1, rOuter), p(a2, rOuter), p(a3, rInner)];
    pts.forEach(([x, y], j) => {
      if (i === 0 && j === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
  }
  shape.closePath();
  if (hole > 0) {
    const h = new THREE.Path();
    h.absarc(0, 0, hole, 0, Math.PI * 2, true);
    shape.holes.push(h);
  }
  return shape;
}

/** Disposes geometries and label-owned materials of a rebuilt subtree; shared mats are kept. */
export function disposeSubtree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    if (m.userData?.ownMaterial && m.material) {
      const mat = m.material as THREE.MeshBasicMaterial;
      if (mat.map && !mat.map.userData?.shared) mat.map.dispose();
      mat.dispose();
    }
  });
}

/** Returns radial position helper for tripod legs. */
export function polar(angleDeg: number, radius: number, y = 0): Vec3 {
  const a = THREE.MathUtils.degToRad(angleDeg);
  return [Math.sin(a) * radius, y, Math.cos(a) * radius];
}
