import * as THREE from 'three';
import type { MaterialLib } from '../materials';
import {
  box,
  cyl,
  labelPlane,
  polar,
  rbox,
  sphere,
  tag,
  torus,
  tube,
  type LabelOpts,
  type Vec3,
} from './helpers';

/**
 * Structural frame builders for the camera-guided turret:
 *   buildMountingBase  — tripod, pedestal, console backplate + goggles shelf (world coords)
 *   buildFrameYoke     — pan turntable + U-yoke + nested `shield` guard subgroup (pan-local)
 *   buildCradle        — tilt trunnion, hangers, tray floor, quick-release clamp (tilt-local)
 *   buildElectronicsBox — olive field enclosure on the left of the pan head (box-local, origin = centre)
 *
 * Units = cm. All materials are shared from MaterialLib and are never disposed here.
 */

const UP: Vec3 = [0, 1, 0];
const DOWN: Vec3 = [0, -1, 0];
const PX: Vec3 = [1, 0, 0];
const NX: Vec3 = [-1, 0, 0];
const PZ: Vec3 = [0, 0, 1];
const NZ: Vec3 = [0, 0, -1];
const RX_HALF: Vec3 = [Math.PI / 2, 0, 0];
const RY_HALF: Vec3 = [0, Math.PI / 2, 0];
const RZ_HALF: Vec3 = [0, 0, Math.PI / 2];
const DEG = Math.PI / 180;

type AxisVec = Vec3;
type FrameKind = 'metal' | 'printed' | 'plywood';

function frameKind(frameId: string): FrameKind {
  return frameId === 'printed' ? 'printed' : frameId === 'plywood' ? 'plywood' : 'metal';
}

function put<T extends THREE.Object3D>(parent: THREE.Object3D, obj: T): T {
  parent.add(obj);
  return obj;
}

function orientY(obj: THREE.Object3D, dir: AxisVec): void {
  const v = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
}

/** Cylinder (truncated cone) spanning two points; local Y is mapped onto p1 − p0. */
function rod(
  parent: THREE.Object3D,
  p0: Vec3,
  p1: Vec3,
  r0: number,
  r1: number,
  mat: THREE.Material,
  seg = 16,
): THREE.Mesh {
  const a = new THREE.Vector3(...p0);
  const b = new THREE.Vector3(...p1);
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, seg, 1, false), mat);
  m.position.copy(a).lerp(b, 0.5);
  orientY(m, [b.x - a.x, b.y - a.y, b.z - a.z]);
  return put(parent, m);
}

/** Rounded box beam spanning two points; local Y is mapped onto p1 − p0. */
function beam(
  parent: THREE.Object3D,
  p0: Vec3,
  p1: Vec3,
  w: number,
  d: number,
  mat: THREE.Material,
  radius = 0.08,
): THREE.Mesh {
  const a = new THREE.Vector3(...p0);
  const b = new THREE.Vector3(...p1);
  const len = a.distanceTo(b);
  const m = rbox(w, len, d, mat, radius);
  m.position.copy(a).lerp(b, 0.5);
  orientY(m, [b.x - a.x, b.y - a.y, b.z - a.z]);
  return put(parent, m);
}

interface BoltOpts {
  washer?: THREE.Material;
  shaft?: number;
  hex?: boolean;
}

/** Hex bolt (head + washer = 2 meshes, optional shaft = +1) sitting on a surface at `pos` facing `dir`. */
function boltOn(
  parent: THREE.Object3D,
  pos: Vec3,
  dir: AxisVec,
  size: number,
  mat: THREE.Material,
  opts: BoltOpts = {},
): void {
  const n = new THREE.Vector3(...dir).normalize();
  const p = new THREE.Vector3(...pos);
  const wMat = opts.washer ?? mat;
  const washer = new THREE.Mesh(new THREE.CylinderGeometry(size * 1.32, size * 1.32, size * 0.14, 14), wMat);
  washer.position.copy(p).addScaledVector(n, size * 0.07);
  orientY(washer, dir);
  put(parent, washer);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(size, size, size * 0.56, opts.hex === false ? 14 : 6), mat);
  head.position.copy(p).addScaledVector(n, size * 0.14 + size * 0.28);
  orientY(head, dir);
  put(parent, head);
  if (opts.shaft) {
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.42, size * 0.42, opts.shaft, 6), mat);
    sh.position.copy(p).addScaledVector(n, -opts.shaft / 2);
    orientY(sh, dir);
    put(parent, sh);
  }
}

/** Socket-head cap screw (head + dark hex socket = 2 meshes) sitting on a surface. */
function screwOn(parent: THREE.Object3D, pos: Vec3, dir: AxisVec, size: number, mat: THREE.Material, socketMat?: THREE.Material): void {
  const n = new THREE.Vector3(...dir).normalize();
  const p = new THREE.Vector3(...pos);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(size, size, size * 0.56, 12), mat);
  head.position.copy(p).addScaledVector(n, size * 0.28);
  orientY(head, dir);
  put(parent, head);
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.52, size * 0.52, size * 0.1, 6), socketMat ?? mat);
  sock.position.copy(p).addScaledVector(n, size * 0.56);
  orientY(sock, dir);
  put(parent, sock);
}

/** Single-mesh hex nut on a surface. */
function nutOn(parent: THREE.Object3D, pos: Vec3, dir: AxisVec, size: number, mat: THREE.Material): THREE.Mesh {
  const n = new THREE.Vector3(...dir).normalize();
  const p = new THREE.Vector3(...pos);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(size, size, size * 0.6, 6), mat);
  m.position.copy(p).addScaledVector(n, size * 0.3);
  orientY(m, dir);
  return put(parent, m);
}

function decal(parent: THREE.Object3D, text: string, width: number, height: number, pos: Vec3, rot: Vec3, opts: Partial<LabelOpts> = {}): void {
  if (typeof document === 'undefined') return;
  put(parent, labelPlane(text, { width, height, pos, rot, ...opts }));
}

type Pt2 = [number, number];

function polygonShape(pts: Pt2[], holes: Pt2[][] = [], map: (p: Pt2) => Pt2 = (p) => p): THREE.Shape {
  const shape = new THREE.Shape();
  pts.forEach((p, i) => {
    const q = map(p);
    if (i === 0) shape.moveTo(q[0], q[1]);
    else shape.lineTo(q[0], q[1]);
  });
  shape.closePath();
  for (const h of holes) {
    const path = new THREE.Path();
    h.forEach((p, i) => {
      const q = map(p);
      if (i === 0) path.moveTo(q[0], q[1]);
      else path.lineTo(q[0], q[1]);
    });
    path.closePath();
    shape.holes.push(path);
  }
  return shape;
}

function roundedHole(cx: number, cy: number, w: number, h: number, r = 0.4): Pt2[] {
  const rr = Math.min(r, w / 2, h / 2);
  const pts: Pt2[] = [];
  const corners: Array<[number, number, number]> = [
    [cx + w / 2 - rr, cy + h / 2 - rr, 0],
    [cx - w / 2 + rr, cy + h / 2 - rr, 90],
    [cx - w / 2 + rr, cy - h / 2 + rr, 180],
    [cx + w / 2 - rr, cy - h / 2 + rr, 270],
  ];
  for (const [ox, oy, start] of corners) {
    for (let k = 0; k <= 3; k++) {
      const a = (start + (k * 90) / 3) * DEG;
      pts.push([ox + Math.cos(a) * rr, oy + Math.sin(a) * rr]);
    }
  }
  return pts;
}

/**
 * Extruded plate lying in the YZ plane (thickness along X, centred at x = xCentre).
 * Points are given as [z, y]. `bevel` expands the outline by `bevel` in YZ, so pass points
 * already inset by that amount when exact outer extents matter.
 */
function plateYZAdd(
  parent: THREE.Object3D,
  pts: Pt2[],
  holes: Pt2[][],
  thickness: number,
  mat: THREE.Material,
  xCentre: number,
  bevel = 0,
): THREE.Mesh {
  const b = bevel;
  const depth = Math.max(0.01, thickness - 2 * b);
  const shape = polygonShape(pts, holes, (p) => [-p[0], p[1]]);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(geo, mat);
  m.rotation.y = Math.PI / 2;
  m.position.x = xCentre;
  return put(parent, m);
}

/** Extruded plate lying in the XZ plane (thickness along Y, centred at y = yCentre). Points are [x, z]. */
function plateXZAdd(
  parent: THREE.Object3D,
  pts: Pt2[],
  holes: Pt2[][],
  thickness: number,
  mat: THREE.Material,
  yCentre: number,
  bevel = 0,
): THREE.Mesh {
  const b = bevel;
  const depth = Math.max(0.01, thickness - 2 * b);
  const shape = polygonShape(pts, holes, (p) => [p[0], -p[1]]);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = yCentre;
  return put(parent, m);
}

/** Extruded plate lying in the XY plane (thickness along Z, centred at z = zCentre). Points are [x, y]. */
function plateXYAdd(
  parent: THREE.Object3D,
  pts: Pt2[],
  holes: Pt2[][],
  thickness: number,
  mat: THREE.Material,
  zCentre: number,
  bevel = 0,
): THREE.Mesh {
  const b = bevel;
  const depth = Math.max(0.01, thickness - 2 * b);
  const shape = polygonShape(pts, holes);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.z = zCentre;
  return put(parent, m);
}

// =====================================================================================
// 1) MOUNTING BASE — tripod + pedestal + console backplate + goggles shelf (world coords)
// =====================================================================================

export function buildMountingBase(mats: MaterialLib): THREE.Group {
  const root = tag(new THREE.Group(), 'mounting-base');
  root.name = 'mounting-base';

  // ------------------------------ central pedestal ------------------------------
  // Ground base foot disk Ø18.8 × 0.8 high (dark steel shoe + olive cap)
  put(root, cyl(9.4, 9.4, 0.55, mats.darkSteel, { pos: [0, 0.275, 0], segments: 48 }));
  put(root, cyl(9.05, 9.05, 0.25, mats.oliveMetal, { pos: [0, 0.675, 0], segments: 48 })); // top y = 0.8
  // Hazard band around the base shoe (yellow ring + 8 black stripe ticks)
  put(root, torus(9.37, 0.15, mats.yellowSafety, { pos: [0, 0.5, 0], rot: RX_HALF, radialSegments: 8, tubularSegments: 48 }));
  for (let i = 0; i < 8; i++) {
    const a = (i * 45 + 22.5) * DEG;
    put(root, rbox(0.52, 0.26, 0.12, mats.blackAnodized, 0.03, { pos: [Math.sin(a) * 9.5, 0.5, Math.cos(a) * 9.5], rot: [0, a, 0] }));
  }
  // M8 anchor bolts through the base cap (4)
  for (const a of [45, 135, 225, 315]) {
    const p = polar(a, 8.15);
    boltOn(root, [p[0], 0.8, p[2]], UP, 0.4, mats.steel, { washer: mats.steel });
  }
  // Tie-down rings at the back-left / back-right of the base
  for (const a of [120, 240]) {
    const p = polar(a, 8.45);
    put(root, rbox(1.2, 0.5, 1.2, mats.darkSteel, 0.1, { pos: [p[0], 0.98, p[2]], rot: [0, a * DEG, 0] }));
    put(root, torus(0.55, 0.14, mats.steel, { pos: [p[0] + Math.sin(a * DEG) * 0.3, 1.55, p[2] + Math.cos(a * DEG) * 0.3], rot: [0, a * DEG, 0], radialSegments: 10, tubularSegments: 22 }));
    boltOn(root, [p[0], 1.23, p[2]], UP, 0.24, mats.steel, { washer: mats.steel });
  }
  // Rating plate decal lying on the base cap top, facing up (readable from the front +Z)
  decal(root, 'TURRET MK-I · 800 mm FOOTPRINT', 3.6, 0.5, [0, 0.812, 7.85], [-Math.PI / 2, 0, 0], {
    fontSize: 44,
    weight: 700,
    color: '#f2e9c9',
    bg: '#1d211c',
    border: '#8b946f',
    texWidth: 1024,
  });

  // Column: Ø9 steel, y 0.8 → 33.4
  put(root, cyl(4.5, 4.5, 32.6, mats.oliveDark, { pos: [0, 17.1, 0], segments: 36 }));
  // Bolted foot flange + cover ring
  put(root, cyl(6.2, 7.0, 1.5, mats.darkSteel, { pos: [0, 1.55, 0], segments: 36 })); // y 0.8..2.3
  put(root, cyl(5.85, 6.25, 0.25, mats.oliveMetal, { pos: [0, 2.425, 0], segments: 36 })); // y 2.3..2.55
  for (let i = 0; i < 6; i++) {
    const a = (i * 60 + 30) * DEG;
    boltOn(root, [Math.sin(a) * 5.55, 2.55, Math.cos(a) * 5.55], UP, 0.34, mats.steel, { washer: mats.steel });
  }
  // Column collar rings (brace collar y≈6.1, loom clamp collars, top collar)
  put(root, cyl(4.85, 4.85, 1.0, mats.darkSteel, { pos: [0, 6.1, 0], segments: 36 }));
  put(root, cyl(4.78, 4.78, 0.55, mats.oliveMetal, { pos: [0, 18.0, 0], segments: 36 }));
  put(root, cyl(4.78, 4.78, 0.55, mats.oliveMetal, { pos: [0, 24.6, 0], segments: 36 }));
  put(root, cyl(5.3, 5.3, 0.5, mats.darkSteel, { pos: [0, 33.15, 0], segments: 36 }));
  // Cable entry grommet on the +Z-left of the column
  {
    const dir = new THREE.Vector3(-0.42, 0, 0.91).normalize();
    const base = new THREE.Vector3(0, 13.4, 0).addScaledVector(dir, 4.42);
    const nut = cyl(0.78, 0.78, 0.36, mats.darkSteel, { segments: 12 });
    nut.position.copy(base).addScaledVector(dir, 0.1);
    orientY(nut, [dir.x, dir.y, dir.z]);
    put(root, nut);
    const boot = cyl(0.56, 0.66, 0.72, mats.rubber, { segments: 16 });
    boot.position.copy(base).addScaledVector(dir, 0.5);
    orientY(boot, [dir.x, dir.y, dir.z]);
    put(root, boot);
    const lip = torus(0.52, 0.1, mats.rubber, { pos: [base.x + dir.x * 0.84, base.y, base.z + dir.z * 0.84], rot: RX_HALF, radialSegments: 8, tubularSegments: 18 });
    lip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    put(root, lip);
  }
  // Loom guide clips on the +Z face of the column (2)
  for (const y of [9.0, 16.2]) {
    put(root, rbox(1.9, 0.85, 0.5, mats.darkSteel, 0.12, { pos: [0, y, 4.62] }));
    put(root, rbox(1.35, 0.62, 0.2, mats.rubber, 0.08, { pos: [0, y, 4.9] }));
    boltOn(root, [0.72, y, 4.87], PZ, 0.2, mats.steel, { washer: mats.steel });
  }
  // Hazard decal on the column front (+Z)
  decal(root, 'KEEP CLEAR\nSLEW ENVELOPE', 4.2, 1.7, [0, 11.4, 4.56], [0, 0, 0], {
    fontSize: 78,
    weight: 800,
    color: '#14160f',
    bg: '#e6b41d',
    border: '#14160f',
    texWidth: 512,
  });

  // Top plate Ø19: y 33.4 → 34.0 (two stacked discs + 4 flange gussets + 4 bolts)
  put(root, cyl(9.5, 9.5, 0.35, mats.darkSteel, { pos: [0, 33.575, 0], segments: 48 })); // 33.4..33.75
  put(root, cyl(9.2, 9.2, 0.25, mats.oliveMetal, { pos: [0, 33.875, 0], segments: 48 })); // 33.75..34.0
  for (const a of [0, 90, 180, 270]) {
    const r = a * DEG;
    const c = Math.cos(r);
    const s = Math.sin(r);
    // plate-like gusset fin oriented radially (local X radial, Y vertical, Z tangential)
    put(root, rbox(2.9, 2.5, 0.45, mats.darkSteel, 0.08, { pos: [c * 6.1, 32.15, s * 6.1], rot: [0, -r, 0] }));
  }
  for (const a of [45, 135, 225, 315]) {
    const p = polar(a, 8.15);
    boltOn(root, [p[0], 34.0, p[2]], UP, 0.36, mats.steel, { washer: mats.steel });
  }

  // ------------------------------ tripod legs ------------------------------
  // Upper hinge collar around the column at y = 18
  put(root, cyl(5.12, 5.12, 1.5, mats.gunmetal, { pos: [0, 18.0, 0], segments: 36 }));
  put(root, cyl(5.24, 5.24, 0.28, mats.steel, { pos: [0, 18.72, 0], segments: 36 }));

  for (const legAz of [60, 180, 300]) {
    const rg = tag(new THREE.Group(), 'mounting-base');
    rg.name = `tripod-leg-${legAz}`;
    root.add(rg);
    const a = legAz * DEG;
    const dx = Math.sin(a);
    const dz = Math.cos(a);
    // tangential unit vector
    const tx = Math.cos(a);
    const tz = -Math.sin(a);
    const P = (r: number, y: number, off = 0): Vec3 => [dx * r + tx * off, y, dz * r + tz * off];

    // hinge bracket block + clevis pin at the pedestal collar
    put(rg, rbox(2.0, 2.3, 2.3, mats.darkSteel, 0.16, { pos: P(5.55, 18.0), rot: [0, a, 0] }));
    put(rg, cyl(0.36, 0.36, 2.9, mats.steel, { pos: P(6.0, 18.1), rot: [Math.PI / 2, a, 0], segments: 16 }));
    nutOn(rg, P(6.0, 18.1, 1.45), [tx, 0, tz], 0.42, mats.steel);

    // upper round steel tube: hinge (r 5.9, y 17.9) → knee (r 21.6, y 8.4)
    const hip = P(6.0, 17.85);
    const kneeTop = P(21.35, 8.55);
    rod(rg, hip, kneeTop, 1.12, 1.12, mats.oliveDark, 18);
    // upper end clamp collar near hinge
    rod(rg, P(6.55, 17.42), P(7.35, 16.94), 1.28, 1.28, mats.darkSteel, 18);
    // secondary cross-brace clamp on the upper tube at r ≈ 14.5 + brace strut from lower collar
    const braceT = (14.5 - 6.0) / (21.35 - 6.0);
    const braceY = 17.85 + (8.55 - 17.85) * braceT;
    const bracePt = P(14.5, braceY);
    // direction along upper tube for clamp collar orientation
    const tubeDir: Vec3 = [dx * (21.35 - 6.0), 8.55 - 17.85, dz * (21.35 - 6.0)];
    const tl = Math.hypot(tubeDir[0], tubeDir[1], tubeDir[2]);
    const tdir: Vec3 = [tubeDir[0] / tl, tubeDir[1] / tl, tubeDir[2] / tl];
    rod(rg, [bracePt[0] - tdir[0] * 0.42, bracePt[1] - tdir[1] * 0.42, bracePt[2] - tdir[2] * 0.42], [bracePt[0] + tdir[0] * 0.42, bracePt[1] + tdir[1] * 0.42, bracePt[2] + tdir[2] * 0.42], 1.3, 1.3, mats.darkSteel, 18);
    // cross-brace strut: lower collar (r 4.85, y 6.1) → upper tube clamp (r 14.5)
    rod(rg, P(4.95, 6.1), bracePt, 0.38, 0.38, mats.steel, 12);
    rod(rg, P(4.95, 6.1), P(5.35, 6.1), 0.62, 0.62, mats.darkSteel, 14);
    put(rg, sphere(0.48, mats.darkSteel, { pos: bracePt, segments: 14, heightSegments: 10 }));

    // knee joint at r≈22, y≈8: clamp collar, pivot bolt, lock knob
    const knee = P(21.7, 8.35);
    put(rg, rbox(2.2, 2.5, 2.2, mats.blackAnodized, 0.3, { pos: knee, rot: [0, a, 0] }));
    put(rg, rbox(2.36, 0.5, 2.36, mats.oliveMetal, 0.12, { pos: knee, rot: [0, a, 0] }));
    rod(rg, P(21.7, 8.35, -1.35), P(21.7, 8.35, 1.35), 0.3, 0.3, mats.steel, 14);
    // lock knob (T-handle) on the outer tangent side of the knee
    rod(rg, P(21.7, 8.35, 1.2), P(21.7, 8.35, 2.1), 0.42, 0.42, mats.darkSteel, 16);
    put(rg, cyl(0.62, 0.62, 0.7, mats.blackAnodized, { pos: P(21.7, 8.35, 2.42), rot: [Math.PI / 2, a, 0], segments: 18 }));

    // telescoping lower leg: knee (r 21.7, y 8.35) → foot (r 39.4, y 1.45)
    const kneeOut = P(21.9, 8.25);
    const sleeveEnd = P(31.8, 3.95);
    const footTop = P(39.3, 1.5);
    rod(rg, kneeOut, sleeveEnd, 0.92, 0.86, mats.oliveDark, 18);
    rod(rg, sleeveEnd, P(32.35, 3.72), 1.02, 1.02, mats.blackAnodized, 18); // sleeve clamp collar
    rod(rg, sleeveEnd, footTop, 0.6, 0.58, mats.steel, 18); // inner chrome/steel telescope
    // adjustment detent pins on the sleeve
    for (const t of [0.32, 0.58]) {
      const pr = 21.9 + (31.8 - 21.9) * t;
      const py = 8.25 + (3.95 - 8.25) * t;
      const q = P(pr + 0.82, py + 0.1);
      put(rg, sphere(0.16, mats.steel, { pos: q, segments: 10, heightSegments: 8 }));
    }

    // leveling foot pad at r≈40: ball joint + steel cup + rubber sole + anchor tab
    const footX = dx * 39.9;
    const footZ = dz * 39.9;
    put(rg, sphere(0.66, mats.steel, { pos: [footX, 1.18, footZ], segments: 18, heightSegments: 12 }));
    put(rg, cyl(1.32, 1.08, 0.42, mats.darkSteel, { pos: [footX, 0.72, footZ], segments: 26 })); // steel cup y 0.51..0.93
    put(rg, cyl(1.52, 1.6, 0.38, mats.rubber, { pos: [footX, 0.32, footZ], segments: 26 })); // rubber sole y 0.13..0.51
    put(rg, cyl(0.72, 0.72, 0.34, mats.gunmetal, { pos: [dx * 39.38, 1.42, dz * 39.38], segments: 18 }));
    // anchor tab + bolt outboard of the foot
    put(rg, rbox(1.9, 0.22, 1.3, mats.darkSteel, 0.06, { pos: [dx * 40.3, 0.24, dz * 40.3], rot: [0, a, 0] }));
    boltOn(rg, [dx * 40.5, 0.35, dz * 40.5], UP, 0.3, mats.steel, { washer: mats.steel });
  }

  // ------------------------------ console backplate on +X ------------------------------
  // plate x 7.6..16.4, y 14.5..31.4, front face z 3.5 (thickness 0.6 → centre z 3.2)
  put(root, rbox(8.8, 16.9, 0.6, mats.olivePaint, 0.16, { pos: [12.0, 22.95, 3.2] }));
  // edge trim
  put(root, box(8.1, 0.26, 0.12, mats.darkSteel, { pos: [12.0, 31.15, 3.5] }));
  put(root, box(8.1, 0.26, 0.12, mats.darkSteel, { pos: [12.0, 14.75, 3.5] }));
  put(root, box(0.26, 16.1, 0.12, mats.darkSteel, { pos: [7.85, 22.95, 3.5] }));
  put(root, box(0.26, 16.1, 0.12, mats.darkSteel, { pos: [16.15, 22.95, 3.5] }));
  // horizontal bracket arms from pedestal (x≈4.0) to plate (x≈8.2) at y 16.2 and 29.6
  for (const y of [16.2, 29.6]) {
    put(root, rbox(4.5, 1.25, 0.7, mats.darkSteel, 0.12, { pos: [6.125, y, 3.15] })); // x 3.875..8.375, z 2.8..3.5
    // collar wrap on the column behind the arm
    put(root, rbox(1.3, 1.7, 1.5, mats.gunmetal, 0.16, { pos: [4.35, y, 2.65] }));
    // 2 bolts per arm on the pedestal side
    boltOn(root, [5.05, y + 0.32, 3.5], PZ, 0.26, mats.steel, { washer: mats.steel });
    boltOn(root, [5.05, y - 0.32, 3.5], PZ, 0.26, mats.steel, { washer: mats.steel });
  }
  // arm gussets under each arm (triangular fins in YZ projecting forward of the console)
  for (const y of [16.2, 29.6]) {
    plateYZAdd(root, [[6.1, y - 0.6], [2.95, y - 0.6], [2.95, y - 2.15]], [], 0.42, mats.darkSteel, 6.25, 0.0);
  }
  // Corner screws on the console plate (4)
  for (const [x, y] of [[8.15, 15.05], [15.85, 15.05], [8.15, 30.85], [15.85, 30.85]] as Pt2[]) {
    screwOn(root, [x, y, 3.5], PZ, 0.26, mats.steel, mats.blackAnodized);
  }
  // Cable pass-through grommets on the bottom strip
  for (const x of [10.4, 14.0]) {
    put(root, torus(0.5, 0.17, mats.rubber, { pos: [x, 15.35, 3.53], radialSegments: 10, tubularSegments: 22 }));
    put(root, cyl(0.42, 0.42, 0.08, mats.rubber, { pos: [x, 15.35, 3.51], rot: RX_HALF, segments: 18 }));
  }
  // Small top-strip legend
  decal(root, 'SAFETY CONSOLE · 12 V DC', 4.6, 0.46, [12.15, 30.25, 3.515], [0, 0, 0], {
    fontSize: 52,
    weight: 700,
    color: '#e9edf2',
    texWidth: 1024,
  });

  // ------------------------------ goggles shelf ------------------------------
  // top surface y = 31.2, x 8.4..16.5, z 3.4..10.6, thickness 0.5
  put(root, rbox(8.1, 0.5, 7.2, mats.darkSteel, 0.12, { pos: [12.45, 30.95, 7.0] }));
  // front lip upturned 0.5 (y 31.2..31.7)
  put(root, rbox(8.1, 0.5, 0.28, mats.oliveMetal, 0.08, { pos: [12.45, 31.45, 10.46] }));
  put(root, box(7.5, 0.1, 0.1, mats.rubber, { pos: [12.45, 31.24, 10.3] }));
  // two triangular gusset brackets underneath (in YZ plane, 0.4 thick)
  for (const x of [8.7, 16.05]) {
    plateYZAdd(root, [[3.55, 30.75], [6.4, 30.75], [3.55, 28.5]], [], 0.4, mats.darkSteel, x, 0.0);
  }
  // shelf bolts on the front lip and gusset feet
  for (const x of [8.9, 16.0]) {
    boltOn(root, [x, 31.7, 10.46], UP, 0.24, mats.steel, { washer: mats.steel });
    boltOn(root, [x, 28.7, 3.52], PZ, 0.24, mats.steel, { washer: mats.steel });
  }
  decal(root, 'PPE PARKING', 2.6, 0.34, [12.45, 31.202, 4.15], [-Math.PI / 2, 0, 0], {
    fontSize: 46,
    weight: 700,
    color: '#cfd6c0',
    texWidth: 512,
  });

  return root;
}

// =====================================================================================
// 2) FRAME YOKE — pan turntable + U-yoke (panGroup-local origin) + nested shield group
// =====================================================================================

export function buildFrameYoke(frameId: string, mats: MaterialLib): THREE.Group {
  const kind = frameKind(frameId);
  const metal = kind === 'metal';
  const printed = kind === 'printed';
  const ply = kind === 'plywood';

  const root = tag(new THREE.Group(), 'frame');
  root.name = `frame-yoke-${kind}`;

  const turnLower = metal ? mats.gunmetal : printed ? mats.printedPlastic : mats.plywood;
  const turnUpper = metal ? mats.oliveMetal : printed ? mats.printedPlastic : mats.plywood;
  const bearingBand = metal ? mats.brass : printed ? mats.printOrange : mats.steel;
  const crossMat = metal ? mats.oliveMetal : printed ? mats.printedPlastic : mats.plywood;
  const armMat = metal ? mats.oliveMetal : printed ? mats.printedPlastic : mats.plywood;
  const accentMat = metal ? mats.brushedAlu : printed ? mats.printOrange : mats.darkSteel;
  const capMat = metal ? mats.darkSteel : printed ? mats.printOrange : mats.steel;
  const boltMat = ply ? mats.brass : mats.steel;

  // ------------------------------ pan turntable ------------------------------
  // bottom local y −1.2 (yoke group sits at world 42.5, pan servo horn tops out at 41.5)
  put(root, cyl(9.8, 9.8, 0.9, turnLower, { pos: [0, -0.65, 0], segments: 48 })); // −1.1 .. −0.2
  put(root, cyl(9.3, 9.3, 0.6, turnUpper, { pos: [0, 0.1, 0], segments: 48 })); // −0.2 .. 0.4
  // visible pan-bearing band at the edge (6810-style thin-section ring)
  put(root, torus(9.6, 0.24, bearingBand, { pos: [0, -0.72, 0], rot: RX_HALF, radialSegments: 10, tubularSegments: 48 }));
  put(root, torus(8.95, 0.09, mats.darkSteel, { pos: [0, 0.4, 0], rot: RX_HALF, radialSegments: 8, tubularSegments: 48 }));
  // central hub + retaining bolt
  put(root, cyl(2.7, 3.0, 0.45, mats.darkSteel, { pos: [0, 0.625, 0], segments: 32 })); // 0.4 .. 0.85
  boltOn(root, [0, 0.85, 0], UP, 0.34, boltMat, { washer: boltMat });
  // 8 perimeter bolts (offset 22.5° so the front index pointer stays clear)
  for (let i = 0; i < 8; i++) {
    const a = (i * 45 + 22.5) * DEG;
    boltOn(root, [Math.sin(a) * 8.45, 0.4, Math.cos(a) * 8.45], UP, 0.28, boltMat, { washer: boltMat });
  }
  // engraved pan-angle tick marks on the front arc (−50° .. +50°)
  for (let d = -50; d <= 50; d += 10) {
    const a = d * DEG;
    const major = d % 20 === 0;
    put(root, box(0.13, 0.07, major ? 0.62 : 0.36, metal ? mats.steel : printed ? mats.plasticWhite : mats.steel, {
      pos: [Math.sin(a) * 7.45, 0.435, Math.cos(a) * 7.45],
      rot: [0, a, 0],
    }));
  }
  // orange index pointer at the front edge (pan 0°)
  put(root, rbox(0.52, 0.3, 1.5, accentMat, 0.08, { pos: [0, 0.55, 8.55] }));

  // ------------------------------ crossbar ------------------------------
  put(root, rbox(30.4, 2.0, 9.2, crossMat, metal ? 0.22 : printed ? 0.5 : 0.14, { pos: [0, 2.6, -0.2] }));
  if (metal) {
    put(root, box(23.0, 0.26, 0.14, mats.brushedAlu, { pos: [0, 2.6, -4.83] }));
    put(root, box(26.0, 0.2, 0.12, mats.darkSteel, { pos: [0, 2.58, 4.4] }));
  } else if (printed) {
    for (const x of [-8.6, 0, 8.6]) {
      put(root, rbox(1.5, 0.34, 8.4, mats.printOrange, 0.12, { pos: [x, 3.74, -0.2] }));
    }
  } else {
    for (const sx of [-1, 1]) {
      put(root, rbox(2.6, 2.1, 9.42, mats.darkSteel, 0.08, { pos: [sx * 9.0, 2.6, -0.2] }));
      for (const dx of [-0.55, 0.55]) {
        boltOn(root, [sx * 9.0 + dx, 2.6, 4.51], PZ, 0.22, mats.steel, { washer: mats.steel });
      }
    }
  }
  // 4 spacers between turntable top (0.4) and crossbar underside (1.6)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      put(root, cyl(1.3, 1.4, 1.2, mats.darkSteel, { pos: [sx * 6.4, 1.0, -0.2 + sz * 2.1], segments: 18 }));
    }
  }
  // 4 bolts clamping the crossbar onto the spacers
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      boltOn(root, [sx * 6.4, 3.6, -0.2 + sz * 2.1], UP, 0.32, boltMat, { washer: boltMat });
    }
  }
  // crossbar front ID plate + decal
  put(root, rbox(6.6, 0.74, 0.1, mats.polymerDark, 0.08, { pos: [0, 2.6, 4.46] }));
  decal(
    root,
    metal ? '6061-T6 · U-YOKE · ±80° PAN' : printed ? 'PETG · 40% INFILL · U-YOKE' : 'BALTIC BIRCH 12 mm · U-YOKE',
    6.2,
    0.52,
    [0, 2.6, 4.52],
    [0, 0, 0],
    { fontSize: 54, weight: 800, color: '#eef2f5', texWidth: 1024 },
  );
  // cable pass-through grommet on the crossbar front
  put(root, torus(0.5, 0.16, mats.rubber, { pos: [5.7, 2.6, 4.44], radialSegments: 10, tubularSegments: 22 }));
  put(root, cyl(0.42, 0.42, 0.12, mats.rubber, { pos: [5.7, 2.6, 4.42], rot: RX_HALF, segments: 18 }));
  // rubber-tipped tilt stop pins on the crossbar top
  for (const sx of [-1, 1]) {
    rod(root, [sx * 11.7, 3.6, 3.5], [sx * 11.7, 4.14, 3.5], 0.26, 0.26, mats.darkSteel, 12);
    put(root, cyl(0.34, 0.34, 0.22, mats.rubber, { pos: [sx * 11.7, 4.24, 3.5], segments: 14 }));
  }

  // ------------------------------ U-yoke arms ------------------------------
  for (const sx of [-1, 1] as const) {
    const xc = sx * 13.5;
    if (metal) {
      const b = 0.14;
      const pts: Pt2[] = [
        [-4.2 + b, 2.6 + b], [4.2 - b, 2.6 + b], [4.2 - b, 12.8], [2.9 - b, 15.6], [2.9 - b, 21.0 - b], [1.9, 22.0 - b],
        [-1.9, 22.0 - b], [-2.9 + b, 21.0 - b], [-2.9 + b, 15.6], [-4.2 + b, 12.8],
      ].map(([z, y]) => [z, z > 3 && y > 12 ? y : y] as Pt2);
      // rebuild cleanly (inset outline by bevel b)
      pts.length = 0;
      pts.push(
        [-(4.2 - b), 2.6 + b], [4.2 - b, 2.6 + b], [4.2 - b, 12.8 - b], [2.9 - b, 15.6 - b], [2.9 - b, 21.0 - b], [1.9 - b, 22.0 - b],
        [-(1.9 - b), 22.0 - b], [-(2.9 - b), 21.0 - b], [-(2.9 - b), 15.6 - b], [-(4.2 - b), 12.8 - b],
      );
      const holes: Pt2[][] = [
        roundedHole(0, 7.25, 2.9 + 2 * b, 4.5 + 2 * b, 0.55 + b),
        roundedHole(0, 12.75, 2.2 + 2 * b, 2.1 + 2 * b, 0.5 + b),
      ];
      plateYZAdd(root, pts, holes, 2.0, armMat, xc, b);
      // smooth machined top cap
      put(root, rbox(2.06, 0.36, 3.5, capMat, 0.14, { pos: [xc, 22.05, 0] }));
      // bolted triangular foot gussets front + rear
      for (const zs of [-1, 1] as const) {
        plateXYAdd(
          root,
          [[sx * 14.5, 3.6], [sx * 11.4, 3.6], [sx * 14.5, 7.5]],
          [],
          0.42,
          mats.darkSteel,
          zs * 4.38,
          0,
        );
        boltOn(root, [sx * 13.7, 4.35, zs * 4.59], [0, 0, zs], 0.25, mats.steel, { washer: mats.steel });
      }
      // arm-to-crossbar base bolt (front)
      boltOn(root, [xc, 3.12, 4.2], PZ, 0.26, mats.steel, { washer: mats.steel });
    } else if (printed) {
      const b = 0.3;
      const pts: Pt2[] = [
        [-(4.2 - b), 2.6 + b], [4.2 - b, 2.6 + b], [4.2 - b, 12.8 - b], [2.9 - b, 15.6 - b], [2.9 - b, 21.0 - b], [1.9 - b, 22.0 - b],
        [-(1.9 - b), 22.0 - b], [-(2.9 - b), 21.0 - b], [-(2.9 - b), 15.6 - b], [-(4.2 - b), 12.8 - b],
      ];
      const holes: Pt2[][] = [
        [[-1.85 - b, 4.85 - 0.0], [1.85 + b, 4.85], [0, 7.25 + b]],
        [[-2.05 - b, 11.15 + b], [0, 8.55 - b], [2.05 + b, 11.15 + b]],
        roundedHole(0, 13.6, 1.6 + 2 * b, 1.9 + 2 * b, 0.5 + b),
      ];
      plateYZAdd(root, pts, holes, 2.0, armMat, xc, b);
      // orange printed foot collar wrapping arm + crossbar (chunky gusset)
      put(root, rbox(2.02, 1.2, 8.44, mats.printOrange, 0.34, { pos: [xc, 3.1, 0] }));
      // orange printed top cap
      put(root, rbox(2.08, 0.5, 3.7, mats.printOrange, 0.22, { pos: [xc, 21.95, 0] }));
      // foot collar bolts into brass heat-set inserts
      for (const dx of [-0.5, 0.5]) {
        boltOn(root, [xc + dx, 3.2, 4.22], PZ, 0.22, mats.steel, { washer: mats.brass });
      }
    } else {
      const b = 0.1;
      const xp = sx * 13.2; // plywood arm x 12.5..13.9 (1.4 thick)
      const pts: Pt2[] = [
        [-(4.1 - b), 2.6 + b], [4.1 - b, 2.6 + b], [4.1 - b, 12.8 - b], [2.8 - b, 15.6 - b], [2.8 - b, 21.0 - b], [1.85 - b, 22.0 - b],
        [-(1.85 - b), 22.0 - b], [-(2.8 - b), 21.0 - b], [-(2.8 - b), 15.6 - b], [-(4.1 - b), 12.8 - b],
      ];
      const holes: Pt2[][] = [
        roundedHole(0, 6.55, 3.3 + 2 * b, 2.5 + 2 * b, 0.35 + b),
        roundedHole(0, 9.85, 3.1 + 2 * b, 2.3 + 2 * b, 0.35 + b),
        roundedHole(0, 12.95, 2.1 + 2 * b, 2.0 + 2 * b, 0.35 + b),
      ];
      plateYZAdd(root, pts, holes, 1.4, armMat, xp, b);
      // steel bearing block bolted to the outer face at the pivot (fills out to x = ±14.5)
      put(root, rbox(0.68, 6.3, 5.9, mats.darkSteel, 0.16, { pos: [sx * 14.16, 18, 0] }));
      // steel corner plates front + rear at the arm foot
      for (const zs of [-1, 1] as const) {
        put(root, rbox(2.5, 3.1, 0.22, mats.darkSteel, 0.08, { pos: [xp, 4.62, zs * 4.26] }));
        boltOn(root, [xp, 5.35, zs * 4.37], [0, 0, zs], 0.26, mats.brass, { washer: mats.steel });
      }
      boltOn(root, [xp, 3.15, 4.2], PZ, 0.26, mats.brass, { washer: mats.steel });
    }

    // ---- trunnion bearing housings at y = 18, z = 0 ----
    // inner face boss (608ZZ outer ring Ø≈4.5) + seal ring + 4 cap screws
    put(root, cyl(2.28, 2.36, 0.42, mats.darkSteel, { pos: [sx * 12.29, 18, 0], rot: RZ_HALF, segments: 28 }));
    put(root, cyl(1.48, 1.48, 0.1, mats.chrome, { pos: [sx * 12.03, 18, 0], rot: RZ_HALF, segments: 24 }));
    for (let i = 0; i < 4; i++) {
      const a = (i * 90 + 45) * DEG;
      screwOn(
        root,
        [sx * 12.08, 18 + Math.cos(a) * 1.82, Math.sin(a) * 1.82],
        [sx, 0, 0],
        0.24,
        mats.steel,
        mats.blackAnodized,
      );
    }
  }

  // left arm outer bearing cap + seal + 4 cap screws (visible outside the left arm)
  put(root, cyl(2.45, 2.45, 0.34, printed ? mats.printOrange : mats.darkSteel, { pos: [-14.68, 18, 0], rot: RZ_HALF, segments: 28 }));
  put(root, cyl(1.45, 1.45, 0.1, mats.chrome, { pos: [-14.9, 18, 0], rot: RZ_HALF, segments: 24 }));
  for (let i = 0; i < 4; i++) {
    const a = (i * 90 + 45) * DEG;
    screwOn(root, [-14.85, 18 + Math.cos(a) * 1.95, Math.sin(a) * 1.95], NX, 0.25, mats.steel, mats.blackAnodized);
  }
  // right arm outer face stays flush at x = 14.5 for the tilt servo boss/screws

  // ------------------------------ shield subgroup (componentId: shield) ------------------------------
  const shieldGroup = tag(new THREE.Group(), 'shield');
  shieldGroup.name = 'guard-shield';
  root.add(shieldGroup);

  // side guard panel on the left: x −15.24 .. −14.52, sits between the electronics box (+X face −15.5) and left arm (−14.5)
  {
    const b = 0.12;
    const pts: Pt2[] = [
      [-3.12, 4.52], [2.98, 4.52], [5.3, 6.48], [6.68, 9.62], [6.68, 15.12], [5.12, 16.48], [2.2, 16.38], [0.22, 15.0],
      [-1.36, 14.5], [-3.12, 13.34],
    ];
    plateYZAdd(shieldGroup, pts, [], 0.72, mats.olivePaint, -14.88, b);
    // raised stiffening rib on the outer face near the forward edge
    put(shieldGroup, rbox(0.16, 6.5, 0.46, mats.oliveMetal, 0.06, { pos: [-15.27, 11.8, 6.05], rot: [-0.16, 0, 0] }));
    // vent slats on the upper front of the panel
    for (let i = 0; i < 3; i++) {
      put(shieldGroup, rbox(0.12, 0.26, 1.5, mats.blackAnodized, 0.04, { pos: [-15.27, 13.45 + i * 0.55, 4.95] }));
    }
    // rubber edge trim on the forward edge
    put(shieldGroup, rbox(0.3, 5.4, 0.22, mats.rubber, 0.08, { pos: [-14.88, 12.35, 6.72], rot: [-0.09, 0, 0] }));
    // 4 mounting bolts into the left yoke arm
    for (const [z, y] of [[-2.3, 6.4], [1.5, 5.6], [5.35, 9.4], [4.2, 15.3]] as Pt2[]) {
      boltOn(shieldGroup, [-15.24, y, z], NX, 0.3, mats.steel, { washer: mats.darkSteel });
    }
    decal(shieldGroup, 'GUARD PANEL · NON-BALLISTIC', 3.5, 0.46, [-15.255, 11.0, 1.85], [0, -Math.PI / 2, 0], {
      fontSize: 46,
      weight: 800,
      color: '#f1e8c8',
      bg: '#2b3424',
      border: '#8d9a7d',
      texWidth: 1024,
    });
  }

  // rear bustle plate behind the payload: z −5.48 .. −4.68, x ±10, y 5.6 .. 16.8
  {
    const b = 0.14;
    const pts: Pt2[] = [
      [-9.86, 5.72], [9.86, 5.72], [9.86, 14.94], [8.12, 16.66], [-8.12, 16.66], [-9.86, 14.94],
    ];
    plateXYAdd(shieldGroup, pts, [], 0.8, mats.oliveDark, -5.08, b);
    for (const y of [8.3, 14.4]) {
      put(shieldGroup, rbox(17.4, 0.42, 0.2, mats.oliveMetal, 0.08, { pos: [0, y, -4.6] }));
      for (const x of [-7.6, 7.6]) {
        boltOn(shieldGroup, [x, y, -4.5], PZ, 0.26, mats.steel, { washer: mats.darkSteel });
      }
      // mounting tabs from the bustle plate to the yoke arms
      for (const sx of [-1, 1]) {
        put(shieldGroup, rbox(2.9, 1.0, 1.25, mats.darkSteel, 0.1, { pos: [sx * 11.15, y, -4.76] }));
        boltOn(shieldGroup, [sx * 11.55, y, -5.385], NZ, 0.28, mats.steel, { washer: mats.steel });
      }
    }
    // vent slots between the straps
    for (const y of [10.9, 11.65]) {
      put(shieldGroup, rbox(4.8, 0.34, 0.1, mats.blackAnodized, 0.06, { pos: [0, y, -4.63] }));
    }
    decal(shieldGroup, 'REAR BUSTLE · GUARD', 3.6, 0.36, [0, 15.45, -4.665], [0, 0, 0], {
      fontSize: 48,
      weight: 700,
      color: '#d7dcc8',
      texWidth: 768,
    });
  }

  return root;
}

// =====================================================================================
// 3) TILT CRADLE — trunnion axle, hanger plates, tray floor and quick-release clamp
//    (tilt-local coordinates: origin = tilt axis, blaster origin at (0, 2.6, 1.5))
// =====================================================================================

export function buildCradle(frameId: string, mats: MaterialLib): THREE.Group {
  const kind = frameKind(frameId);
  const metal = kind === 'metal';
  const printed = kind === 'printed';
  const ply = kind === 'plywood';

  const root = tag(new THREE.Group(), 'frame');
  root.name = `cradle-${kind}`;

  const hangerMat = metal ? mats.darkSteel : printed ? mats.printedPlastic : mats.plywood;
  const trayMat = metal ? mats.oliveMetal : printed ? mats.printedPlastic : mats.plywood;
  const accentMat = metal ? mats.oliveDark : printed ? mats.printOrange : mats.darkSteel;
  const clampMat = metal ? mats.gunmetal : printed ? mats.printOrange : mats.darkSteel;
  const boltMat = ply ? mats.brass : mats.steel;
  const bevel = metal ? 0.12 : printed ? 0.3 : 0.1;

  // ------------------------------ trunnion axle ------------------------------
  // spans through both yoke bearing housings (x −15.2 .. +14.8) at y = 0, z = 0
  rod(root, [-15.2, 0, 0], [14.8, 0, 0], 0.95, 0.95, mats.steel, 22);
  // stepped shoulders + lock collars either side of the hangers
  for (const x of [-11.4, 11.4]) {
    rod(root, [x - 0.55, 0, 0], [x + 0.55, 0, 0], 1.35, 1.35, boltMat, 20);
  }
  // drum hubs on the hanger plates (inner and outer faces)
  for (const sx of [-1, 1] as const) {
    const x = sx * 9.7;
    put(root, cyl(2.25, 2.25, 1.9, accentMat, { pos: [x, 0, 0], rot: RZ_HALF, segments: 28 })); // x ±(8.75..10.65)
    put(root, cyl(1.55, 1.55, 0.22, mats.chrome, { pos: [x + sx * 1.06, 0, 0], rot: RZ_HALF, segments: 22 }));
  }

  // ------------------------------ hanger plates ------------------------------
  // side plates at x = ±9.7, thickness 1.2, spanning z −11.5 .. +21 and hanging
  // from the trunnion down to the tray floor (top at y = −8.3)
  for (const sx of [-1, 1] as const) {
    const x = sx * 9.7;
    const pts: Pt2[] = [
      [-10.9 + bevel, -9.12],
      [20.4 - bevel, -9.12],
      [20.4 - bevel, -8.3 + bevel],
      [8.6, -8.3 + bevel],
      [4.4, -5.4],
      [3.0, -1.6],
      [2.5, 1.9],
      [1.45, 2.95 - bevel],
      [-1.45, 2.95 - bevel],
      [-2.5, 1.9],
      [-3.6, -2.2],
      [-6.8, -6.6],
      [-9.8, -8.3 + bevel],
      [-10.9 + bevel, -8.3 + bevel],
    ];
    const holes: Pt2[][] = [
      roundedHole(0, 0, 2.9 + 2 * bevel, 2.9 + 2 * bevel, 1.45 + bevel),
      roundedHole(6.6, -5.7, 3.4 + 2 * bevel, 1.7 + 2 * bevel, 0.6 + bevel),
      roundedHole(-6.4, -6.9, 2.8 + 2 * bevel, 1.4 + 2 * bevel, 0.5 + bevel),
    ];
    plateYZAdd(root, pts, holes, 1.2, hangerMat, x, bevel);
    // outer gusset strips along the lower edge
    put(root, rbox(0.34, 0.8, 27.0, accentMat, 0.1, { pos: [x + sx * 0.74, -8.35, 4.6] }));
    // tray-to-hanger bolts (2 per side front + rear)
    for (const z of [-7.5, 1.5, 11.0, 17.0]) {
      boltOn(root, [x + sx * 0.6, -8.02, z], UP, 0.24, boltMat, { washer: mats.darkSteel });
    }
  }

  // ------------------------------ tray floor ------------------------------
  // top face at y = −8.3, x ±9.1, z −11.5 .. +21 (thickness 0.95)
  put(root, rbox(18.2, 0.95, 32.5, trayMat, metal ? 0.18 : printed ? 0.5 : 0.12, { pos: [0, -8.775, 4.75] }));
  // raised side lips and end stops
  for (const sx of [-1, 1] as const) {
    put(root, rbox(0.5, 0.62, 31.4, accentMat, 0.12, { pos: [sx * 8.75, -7.98, 4.75] }));
  }
  put(root, rbox(17.2, 0.7, 0.5, accentMat, 0.12, { pos: [0, -7.95, 20.9] }));
  put(root, rbox(17.2, 0.7, 0.5, accentMat, 0.12, { pos: [0, -7.95, -11.4] }));
  // underside stiffening ribs
  for (const z of [-5.5, 3.5, 12.5]) {
    put(root, rbox(17.6, 0.62, 1.1, accentMat, 0.1, { pos: [0, -9.56, z] }));
  }
  // rubber anti-slip pads on the tray deck
  for (const z of [-7.5, 10.0, 15.5]) {
    put(root, rbox(12.5, 0.16, 2.6, mats.rubber, 0.06, { pos: [0, -8.24, z] }));
  }

  // ------------------------------ quick-release clamp ------------------------------
  // Post at tilt-local z = +4.9 rises from the tray to the blaster underside rail
  // (blaster origin z = 1.5, underside contact pad y ≈ +1.4 .. +2.2 in tilt-local).
  const cz = 4.9;
  // post body + bolted foot plate
  put(root, rbox(3.6, 8.6, 2.8, clampMat, printed ? 0.35 : 0.22, { pos: [0, -3.75, cz] })); // y −8.05 .. 0.55
  put(root, rbox(6.0, 0.55, 4.4, accentMat, 0.14, { pos: [0, -8.02, cz] }));
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      boltOn(root, [sx * 2.45, -7.72, cz + sz * 1.6], UP, 0.24, boltMat, { washer: mats.darkSteel });
    }
  }
  // saddle cradle: lower jaw + rubber contact pad (top y = 1.42)
  put(root, rbox(6.15, 0.72, 3.6, clampMat, 0.16, { pos: [0, 0.85, cz] })); // y 0.49 .. 1.21
  put(root, rbox(5.75, 0.24, 3.2, mats.rubber, 0.07, { pos: [0, 1.30, cz] })); // 1.18 .. 1.42
  // side jaws hugging the blaster flanks
  for (const sx of [-1, 1] as const) {
    put(root, rbox(0.72, 2.2, 3.6, clampMat, 0.16, { pos: [sx * 2.82, 1.62, cz] })); // y 0.52 .. 2.72
    put(root, rbox(0.22, 1.5, 2.7, mats.rubber, 0.07, { pos: [sx * 2.36, 1.72, cz] }));
  }
  // quick-release cam lever on the right (+X) jaw
  put(root, rbox(1.9, 0.46, 0.86, mats.steel, 0.12, { pos: [4.05, 1.62, cz + 0.9] }));
  put(root, cyl(0.42, 0.42, 1.15, mats.chrome, { pos: [3.55, 1.62, cz + 0.9], rot: RX_HALF, segments: 18 }));
  put(root, rbox(1.25, 0.62, 0.34, mats.safetyOrange, 0.12, { pos: [4.7, 1.62, cz + 0.9] }));
  // tension thumbwheel + threaded stud on the left (−X) jaw
  put(root, cyl(0.62, 0.62, 0.5, mats.blackAnodized, { pos: [-3.75, 1.62, cz], rot: RZ_HALF, segments: 16 }));
  rod(root, [-3.5, 1.62, cz], [-4.5, 1.62, cz], 0.17, 0.17, mats.steel, 10);
  // cam-lock pin through saddle and post
  rod(root, [-3.55, 0.95, cz], [3.55, 0.95, cz], 0.26, 0.26, mats.steel, 14);
  nutOn(root, [3.56, 0.95, cz], PX, 0.38, mats.steel);
  // front post stiffener ribs
  for (const sx of [-1, 1] as const) {
    put(root, box(0.22, 6.2, 0.9, accentMat, { pos: [sx * 1.5, -4.6, cz + 1.52] }));
  }
  // decals
  decal(root, 'QUICK-RELEASE · CAM CLAMP', 2.9, 0.4, [-1.05, -3.6, cz + 1.44], [0, 0, 0], {
    fontSize: 42,
    weight: 800,
    color: '#f2e9c9',
    bg: '#1d211c',
    border: '#8b946f',
    texWidth: 512,
  });
  decal(root, 'TILT CRADLE · INERT PAYLOAD MOUNT', 4.8, 0.42, [0, -8.74, 21.01], [0, 0, 0], {
    fontSize: 44,
    weight: 800,
    color: '#eef2f5',
    bg: '#252c22',
    texWidth: 1024,
  });
  decal(root, metal ? '6061-T6 CRADLE' : printed ? 'PETG CRADLE · 40%' : 'BIRCH PLY CRADLE', 3.4, 0.36, [-9.72, -6.9, 12.2], [0, -Math.PI / 2, 0], {
    fontSize: 44,
    weight: 700,
    color: '#f1e8c8',
    bg: '#2b3424',
    texWidth: 512,
  });

  return root;
}

// =====================================================================================
// 4) ELECTRONICS ENCLOSURE — olive die-cast box on the left of the pan head
//    (box-local coords: origin = centre, 12 × 16 × 10; lid on −X outer face)
// =====================================================================================

export function buildElectronicsBox(mats: MaterialLib): THREE.Group {
  const root = tag(new THREE.Group(), 'electronics-box');
  root.name = 'electronics-box';

  // ------------------------------ body + lid ------------------------------
  // main die-cast shell x −4.9 .. +6.0, y ±8.0, z ±5.0
  put(root, rbox(10.9, 16.0, 10.0, mats.olivePaint, 0.7, { pos: [0.55, 0, 0] }));
  // lid frame (slightly inset) and gasket seam
  put(root, rbox(1.15, 15.4, 9.4, mats.oliveMetal, 0.4, { pos: [-5.42, 0, 0] })); // x −6.0 .. −4.85
  put(root, rbox(0.16, 15.86, 9.86, mats.rubber, 0.07, { pos: [-4.86, 0, 0] }));
  // raised lid stiffening cross and centre boss
  put(root, rbox(0.26, 12.6, 1.0, mats.oliveDark, 0.1, { pos: [-5.98, 0, 0] }));
  put(root, rbox(0.26, 1.0, 7.2, mats.oliveDark, 0.1, { pos: [-5.98, 0, 0] }));
  put(root, cyl(1.15, 1.15, 0.3, mats.oliveDark, { pos: [-6.02, 0, 0], rot: RZ_HALF, segments: 26 }));

  // 4 corner lid screws
  for (const sy of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      screwOn(root, [-6.0, sy * 6.75, sz * 3.75], NX, 0.34, mats.steel, mats.blackAnodized);
    }
  }

  // 2 draw latches on the front (+Z) edge, spanning the lid seam
  for (const sy of [-1, 1] as const) {
    const y = sy * 4.9;
    put(root, rbox(2.1, 0.9, 0.28, mats.steel, 0.1, { pos: [-5.1, y, 5.06] }));
    put(root, rbox(0.34, 1.5, 0.42, mats.steel, 0.1, { pos: [-5.78, y, 5.08] }));
    put(root, rbox(1.15, 0.62, 0.32, mats.blackAnodized, 0.1, { pos: [-4.35, y, 5.1] }));
    // hinge barrels on the rear (−Z) edge
    put(root, cyl(0.42, 0.42, 1.9, mats.darkSteel, { pos: [-5.05, y, -5.06], rot: RZ_HALF, segments: 14 }));
    put(root, box(0.7, 0.2, 0.2, mats.blackAnodized, { pos: [-5.05, y, -5.17] }));
  }

  // ------------------------------ cooling ribs on the rear face ------------------------------
  for (let i = 0; i < 5; i++) {
    put(root, rbox(4.6, 0.34, 0.46, mats.oliveDark, 0.12, { pos: [-3.0 + 0.55, -5.2 + i * 2.6, -5.14] }));
  }

  // ------------------------------ mounting brackets to the left yoke arm ------------------------------
  // two steel L-brackets below the shield zone (box-local y ≈ −3.7 → pan-local y ≈ 3.8)
  for (const sz of [-1, 1] as const) {
    const z = sz * 2.1;
    put(root, rbox(2.9, 2.3, 2.5, mats.darkSteel, 0.18, { pos: [7.0, -3.7, z] })); // x 5.55 .. 8.45, overlaps arm
    put(root, rbox(0.36, 2.9, 2.9, mats.gunmetal, 0.12, { pos: [6.05, -3.7, z] }));
    for (const dy of [-0.62, 0.62]) {
      boltOn(root, [8.45, -3.7 + dy, z], PX, 0.3, mats.steel, { washer: mats.steel });
    }
    // vertical stiffening web under the bracket
    put(root, box(1.9, 1.3, 0.3, mats.darkSteel, { pos: [6.8, -5.45, z] }));
  }

  // ------------------------------ two cable glands on the bottom face ------------------------------
  for (const [gx, gz] of [[-0.6, 1.7], [-0.6, -1.8]] as Pt2[]) {
    put(root, cyl(1.15, 1.15, 0.55, mats.blackAnodized, { pos: [gx, -8.22, gz], segments: 6 })); // hex locknut
    put(root, cyl(0.86, 0.86, 0.75, mats.polymerDark, { pos: [gx, -8.7, gz], segments: 18 }));
    put(root, cyl(0.58, 0.64, 0.55, mats.rubber, { pos: [gx, -9.3, gz], segments: 16 }));
    rod(root, [gx, -9.5, gz], [gx + 0.25, -11.6, gz + 0.1], 0.38, 0.34, mats.rubber, 12);
  }

  // ------------------------------ side vents + decals ------------------------------
  // vent slots near the top of the body front (+Z)
  for (let i = 0; i < 4; i++) {
    put(root, rbox(2.8, 0.26, 0.12, mats.blackAnodized, 0.05, { pos: [2.4, -5.4 + i * 0.62, 5.02] }));
  }
  // weight / spec plate on the front face
  put(root, rbox(3.6, 1.5, 0.1, mats.polymerDark, 0.08, { pos: [1.6, 3.6, 5.04] }));
  decal(root, 'BUS HUB · 5 V DIST', 3.2, 0.42, [1.6, 3.95, 5.1], [0, 0, 0], { fontSize: 46, weight: 800, color: '#e9edf2', texWidth: 512 });
  decal(root, 'ENCLOSURE IP65', 3.2, 0.34, [1.6, 3.3, 5.1], [0, 0, 0], { fontSize: 42, weight: 600, color: '#b9c4b0', texWidth: 512 });

  // main lid label (faces −X)
  put(root, rbox(0.1, 3.5, 6.2, mats.polymerDark, 0.08, { pos: [-6.02, 3.9, 0] }));
  decal(root, 'CAMERA USB HUB\nSERVO POWER DIST', 5.4, 2.7, [-6.09, 3.9, 0], [0, -Math.PI / 2, 0], {
    fontSize: 62,
    weight: 800,
    color: '#f2e9c9',
    bg: '#1d211c',
    border: '#8b946f',
    texWidth: 512,
  });
  decal(root, 'FIELD ENCLOSURE · SEALED', 4.8, 0.42, [-6.09, -6.15, 0], [0, -Math.PI / 2, 0], {
    fontSize: 44,
    weight: 700,
    color: '#e7ecd6',
    texWidth: 768,
  });
  decal(root, 'NON-OPERATIONAL DEMO PROP', 4.8, 0.36, [-6.09, -7.0, 0], [0, -Math.PI / 2, 0], {
    fontSize: 38,
    weight: 700,
    color: '#d6c98f',
    texWidth: 768,
  });

  return root;
}
