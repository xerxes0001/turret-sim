import * as THREE from 'three';
import type { MaterialLib } from '../materials';
import {
  addBolt,
  addScrew,
  box,
  cyl,
  labelPlane,
  rbox,
  tag,
  torus,
  tube,
} from './helpers';
import type { Vec3 } from './helpers';

/** Toggle for the alternative high-torque servo silhouette. */
function isHighTorque(servoId: string): boolean {
  return servoId === 'highTorque';
}

const v3 = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z];

interface PigtailOpts {
  /** Point where the cable exits the servo body. */
  origin: Vec3;
  /** Outward direction of the rubber strain-relief grommet. */
  out: Vec3;
  /** Centre of the white 3-pin plug. */
  end: Vec3;
  /** Preferred wire-separation (side) direction. */
  sidePref?: Vec3;
  spacing?: number;
  wireR?: number;
  grommetR?: number;
  plug?: [number, number, number];
  bow?: Vec3;
}

/** 3-wire (red / black / white) servo-bus pigtail with grommet and white 3-pin 5264-style plug. */
function addPigtail(parent: THREE.Object3D, mats: MaterialLib, o: PigtailOpts): void {
  const origin = new THREE.Vector3(...o.origin);
  const end = new THREE.Vector3(...o.end);
  const outV = new THREE.Vector3(...o.out).normalize();
  const dir = end.clone().sub(origin).normalize();
  const pref = o.sidePref ? new THREE.Vector3(...o.sidePref) : new THREE.Vector3(0, 1, 0);
  const side = pref.clone().addScaledVector(dir, -pref.dot(dir));
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0).addScaledVector(dir, -dir.x);
  side.normalize();
  const up = new THREE.Vector3().crossVectors(dir, side).normalize();

  const gromR = o.grommetR ?? 0.26;
  const grom = cyl(gromR, gromR * 1.14, 0.46, mats.rubber, { segments: 18 });
  grom.position.copy(origin).addScaledVector(outV, 0.08);
  grom.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), outV);
  parent.add(grom);
  const gromRib = torus(gromR * 0.92, 0.05, mats.rubber, { radialSegments: 8, tubularSegments: 18 });
  gromRib.position.copy(origin).addScaledVector(outV, 0.27);
  gromRib.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), outV);
  parent.add(gromRib);

  const spacing = o.spacing ?? 0.21;
  const wireR = o.wireR ?? 0.07;
  const plugDim = o.plug ?? [1.15, 0.48, 0.68];
  const plugLen = plugDim[2];
  const back = end.clone().addScaledVector(dir, -plugLen / 2);
  const bowV = new THREE.Vector3(...(o.bow ?? [0, 0, 0]));
  const wireMats = [mats.wireRed, mats.wireBlack, mats.wireWhite];
  for (let k = -1; k <= 1; k++) {
    const off = side.clone().multiplyScalar(spacing * k);
    const p0 = origin.clone().addScaledVector(outV, -0.04).addScaledVector(off, 0.72);
    const p1 = origin.clone().addScaledVector(outV, 0.46).addScaledVector(off, 0.72);
    const p3 = back.clone().add(off);
    const p2 = p1.clone().lerp(p3, 0.55).add(bowV).addScaledVector(off, 0.16);
    parent.add(
      tube([v3(p0), v3(p1), v3(p2), v3(p3)], wireR, wireMats[k + 1], { tubularSegments: 22, radialSegments: 7 }),
    );
  }

  const basis = new THREE.Matrix4().makeBasis(side, up, dir);
  const pg = new THREE.Group();
  pg.position.copy(end);
  pg.quaternion.setFromRotationMatrix(basis);
  parent.add(pg);
  pg.add(rbox(plugDim[0], plugDim[1], plugLen, mats.plasticWhite, 0.07));
  // rear wire-entry collar + locking latch
  pg.add(rbox(plugDim[0] * 0.86, plugDim[1] * 0.72, 0.14, mats.plasticWhite, 0.04, { pos: [0, 0, -plugLen / 2 - 0.02] }));
  pg.add(rbox(plugDim[0] * 0.44, 0.11, plugLen * 0.6, mats.plasticWhite, 0.03, { pos: [0, plugDim[1] / 2 + 0.04, -0.04] }));
  // three contact windows on the mating face
  for (let k = -1; k <= 1; k++) {
    pg.add(box(0.11, 0.17, 0.04, mats.pcbBlack, { pos: [spacing * k, 0, plugLen / 2 + 0.005] }));
  }
  // moulded side grip ribs
  pg.add(box(plugDim[0] + 0.03, 0.06, 0.1, mats.plasticGray, { pos: [0, 0, -0.12] }));
}

export function buildPanServo(servoId: string, mats: MaterialLib): THREE.Group {
  const high = isHighTorque(servoId);
  const root = tag(new THREE.Group(), 'servo-pan');
  root.name = high ? 'pan-servo-highTorque' : 'pan-servo-sts3215';

  if (!high) {
    // ---------- dark-steel U cradle bolted to pedestal top plate (local y = -0.6) ----------
    root.add(rbox(7.0, 0.36, 5.4, mats.darkSteel, 0.1, { pos: [0, -0.42, 0] }));
    root.add(rbox(3.3, 0.44, 2.3, mats.rubber, 0.06, { pos: [0, -0.02, 0] }));
    root.add(rbox(0.36, 2.54, 3.9, mats.darkSteel, 0.06, { pos: [2.22, 1.03, 0] }));
    root.add(rbox(0.36, 2.54, 3.9, mats.darkSteel, 0.06, { pos: [-2.22, 1.03, 0] }));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBolt(root, sx * 2.95, -0.24, sz * 1.95, { axis: '-y', size: 0.38, mat: mats.steel, washerMat: mats.steel, shaft: false });
      }
    }

    // ---------- PA+GF bus-servo body 4.0 x 4.5 x 3.0 (y 0.2..4.7) ----------
    root.add(rbox(4.0, 4.5, 3.0, mats.blackPolymer, 0.34, { pos: [0, 2.45, 0] }));
    root.add(rbox(4.04, 0.07, 3.04, mats.polymerGray, 0.03, { pos: [0, 1.28, 0] }));
    // side mounting ears at mid-height resting on the cradle walls
    root.add(rbox(0.88, 0.32, 1.5, mats.blackPolymer, 0.08, { pos: [2.40, 2.46, 0] }));
    root.add(rbox(0.88, 0.32, 1.5, mats.blackPolymer, 0.08, { pos: [-2.40, 2.46, 0] }));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addScrew(root, sx * 2.22, 2.62, sz * 0.48, { axis: '-y', size: 0.2, headMat: mats.steel, shaftMat: mats.steel });
      }
    }

    // ---------- gearbox / output housing (radius ~1.55, y 4.7..5.9) ----------
    root.add(cyl(1.55, 1.66, 1.2, mats.blackPolymer, { pos: [0, 5.3, 0], segments: 36 }));
    root.add(cyl(1.69, 1.69, 0.16, mats.gunmetal, { pos: [0, 4.78, 0], segments: 36 }));
    root.add(torus(1.4, 0.075, mats.gunmetal, { pos: [0, 5.9, 0], rot: [Math.PI / 2, 0, 0], radialSegments: 10, tubularSegments: 36 }));
    // brass gear peek / set-screw hub on the gearbox front
    root.add(cyl(0.36, 0.36, 0.2, mats.brass, { pos: [0.8, 5.3, 1.4], rot: [Math.PI / 2, 0, 0], segments: 22 }));
    root.add(cyl(0.22, 0.22, 0.24, mats.gunmetal, { pos: [0.8, 5.3, 1.42], rot: [Math.PI / 2, 0, 0], segments: 16 }));
    root.add(cyl(0.065, 0.065, 0.08, mats.darkSteel, { pos: [0.8, 5.3, 1.54], rot: [Math.PI / 2, 0, 0], segments: 6 }));

    // ---------- 25T shaft + aluminium horn up to local y ~6.9 ----------
    root.add(cyl(0.3, 0.3, 0.34, mats.chrome, { pos: [0, 6.02, 0], segments: 22 }));
    root.add(cyl(1.12, 1.16, 0.22, mats.aluminum, { pos: [0, 6.27, 0], segments: 32 }));
    root.add(rbox(2.5, 0.16, 0.44, mats.aluminum, 0.05, { pos: [0, 6.46, 0] }));
    root.add(rbox(0.44, 0.16, 2.5, mats.aluminum, 0.05, { pos: [0, 6.46, 0] }));
    root.add(cyl(0.5, 0.58, 0.34, mats.chrome, { pos: [0, 6.71, 0], segments: 26 }));
    root.add(cyl(0.2, 0.2, 0.1, mats.steel, { pos: [0, 6.9, 0], segments: 6 }));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addScrew(root, sx * 0.57, 6.38, sz * 0.57, { axis: '-y', size: 0.15, headMat: mats.darkSteel });
      }
    }

    // ---------- front label plate (+Z) ----------
    root.add(rbox(3.5, 2.15, 0.1, mats.polymerDark, 0.08, { pos: [0, 2.82, 1.51] }));
    root.add(box(3.3, 0.2, 0.05, mats.blueMetal, { pos: [0, 3.79, 1.57] }));
    root.add(
      labelPlane('STS3215', {
        width: 3.15,
        height: 0.66,
        fontSize: 104,
        weight: 800,
        color: '#f4f7fa',
        pos: [0, 3.27, 1.582],
        texWidth: 768,
      }),
    );
    root.add(
      labelPlane('BUS SERVO · 7.4V · 19.5kg·cm', {
        width: 3.3,
        height: 0.32,
        fontSize: 46,
        weight: 600,
        color: '#c9d8e8',
        pos: [0, 2.72, 1.582],
        texWidth: 1024,
      }),
    );
    root.add(box(3.1, 0.05, 0.04, mats.safetyOrange, { pos: [0, 2.42, 1.575] }));
    root.add(
      labelPlane('ID 1 · PAN', {
        width: 2.0,
        height: 0.42,
        fontSize: 50,
        weight: 800,
        color: '#ffffff',
        bg: '#d95b18',
        pos: [-0.25, 2.07, 1.582],
        texWidth: 512,
      }),
    );
    // status LED dot, front upper-right
    root.add(cyl(0.16, 0.16, 0.06, mats.pcbBlack, { pos: [1.66, 4.33, 1.52], rot: [Math.PI / 2, 0, 0], segments: 16 }));
    root.add(cyl(0.085, 0.085, 0.08, mats.ledGreen, { pos: [1.66, 4.33, 1.55], rot: [Math.PI / 2, 0, 0], segments: 14 }));

    // ---------- 3-wire pigtail, lower rear-right ----------
    addPigtail(root, mats, {
      origin: [1.1, 1.15, -1.44],
      out: [0.25, 0.05, -0.96],
      end: [3.15, 0.58, -2.85],
      sidePref: [0.45, 0.3, 0.84],
      bow: [0.12, 0.3, -0.2],
      spacing: 0.21,
      wireR: 0.07,
      grommetR: 0.26,
      plug: [1.15, 0.48, 0.68],
    });
    return root;
  }

  // ======================= HIGH-TORQUE PAN SERVO =======================
  // ---------- heavier steel cradle ----------
  root.add(rbox(9.2, 0.44, 6.2, mats.darkSteel, 0.12, { pos: [0, -0.38, 0] }));
  root.add(rbox(4.3, 0.26, 3.2, mats.rubber, 0.06, { pos: [0, -0.03, 0] }));
  root.add(rbox(0.5, 2.36, 4.9, mats.darkSteel, 0.07, { pos: [2.91, 1.02, 0] }));
  root.add(rbox(0.5, 2.36, 4.9, mats.darkSteel, 0.07, { pos: [-2.91, 1.02, 0] }));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBolt(root, sx * 3.92, -0.16, sz * 2.42, { axis: '-y', size: 0.46, mat: mats.steel, washerMat: mats.steel, shaft: false });
      addBolt(root, sx * 1.0, -0.16, sz * 2.45, { axis: '-y', size: 0.4, mat: mats.steel, washerMat: mats.steel, shaft: false });
    }
  }

  // ---------- gunmetal body 5.2 x 5.8 x 4.0 (y 0.1..5.9) ----------
  root.add(rbox(5.2, 5.8, 4.0, mats.gunmetal, 0.3, { pos: [0, 3.0, 0] }));
  root.add(rbox(5.24, 0.08, 4.04, mats.steel, 0.03, { pos: [0, 1.25, 0] }));
  // horizontal cooling fins on both sides
  for (let i = 0; i < 5; i++) {
    const y = 1.65 + i * 0.72;
    root.add(rbox(0.34, 0.16, 3.4, mats.castIron, 0.05, { pos: [2.68, y, 0] }));
    root.add(rbox(0.34, 0.16, 3.4, mats.castIron, 0.05, { pos: [-2.68, y, 0] }));
  }
  // silver / chrome end caps on the sides (top and bottom bands)
  for (const sx of [-1, 1]) {
    root.add(rbox(0.22, 0.72, 3.5, mats.chrome, 0.08, { pos: [sx * 2.66, 0.72, 0] }));
    root.add(rbox(0.22, 0.6, 3.5, mats.chrome, 0.08, { pos: [sx * 2.66, 5.25, 0] }));
  }
  // mounting ears
  root.add(rbox(1.0, 0.42, 1.8, mats.gunmetal, 0.08, { pos: [3.06, 2.36, 0] }));
  root.add(rbox(1.0, 0.42, 1.8, mats.gunmetal, 0.08, { pos: [-3.06, 2.36, 0] }));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addScrew(root, sx * 2.9, 2.57, sz * 0.55, { axis: '-y', size: 0.24, headMat: mats.steel, shaftMat: mats.steel });
    }
  }
  // brass gear peek hub + set screw
  root.add(cyl(0.42, 0.42, 0.22, mats.brass, { pos: [1.25, 5.15, 1.93], rot: [Math.PI / 2, 0, 0], segments: 22 }));
  root.add(cyl(0.26, 0.26, 0.26, mats.darkSteel, { pos: [1.25, 5.15, 1.95], rot: [Math.PI / 2, 0, 0], segments: 16 }));
  root.add(cyl(0.075, 0.075, 0.09, mats.steel, { pos: [1.25, 5.15, 2.08], rot: [Math.PI / 2, 0, 0], segments: 6 }));

  // ---------- chrome output flange + heavy horn to local y ~6.9 ----------
  root.add(cyl(1.8, 1.95, 0.42, mats.chrome, { pos: [0, 6.1, 0], segments: 36 }));
  root.add(cyl(1.36, 1.42, 0.22, mats.aluminum, { pos: [0, 6.42, 0], segments: 32 }));
  root.add(rbox(3.0, 0.18, 0.52, mats.aluminum, 0.05, { pos: [0, 6.62, 0] }));
  root.add(rbox(0.52, 0.18, 3.0, mats.aluminum, 0.05, { pos: [0, 6.62, 0] }));
  root.add(cyl(0.6, 0.68, 0.34, mats.chrome, { pos: [0, 6.75, 0], segments: 28 }));
  root.add(cyl(0.24, 0.24, 0.1, mats.steel, { pos: [0, 6.9, 0], segments: 6 }));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addScrew(root, sx * 0.72, 6.53, sz * 0.72, { axis: '-y', size: 0.18, headMat: mats.darkSteel });
    }
  }

  // ---------- front label plate (+Z) ----------
  root.add(rbox(4.5, 2.62, 0.1, mats.pcbBlack, 0.1, { pos: [0, 2.98, 2.01] }));
  root.add(box(4.3, 0.26, 0.07, mats.safetyOrange, { pos: [0, 4.14, 2.07] }));
  root.add(
    labelPlane('HIGH-TORQUE\nBUS SERVO', {
      width: 4.25,
      height: 1.0,
      fontSize: 82,
      weight: 800,
      color: '#f4f7fa',
      pos: [0, 3.42, 2.085],
      texWidth: 768,
    }),
  );
  root.add(
    labelPlane('12V · 60kg·cm', {
      width: 3.6,
      height: 0.42,
      fontSize: 56,
      weight: 700,
      color: '#c9d8e8',
      pos: [0, 2.66, 2.085],
      texWidth: 768,
    }),
  );
  root.add(box(4.0, 0.05, 0.04, mats.safetyOrange, { pos: [0, 2.36, 2.075] }));
  root.add(
    labelPlane('ID 1 · PAN', {
      width: 2.2,
      height: 0.46,
      fontSize: 52,
      weight: 800,
      color: '#ffffff',
      bg: '#d95b18',
      pos: [0, 2.02, 2.085],
      texWidth: 512,
    }),
  );
  root.add(cyl(0.2, 0.2, 0.06, mats.pcbBlack, { pos: [2.04, 4.55, 2.03], rot: [Math.PI / 2, 0, 0], segments: 16 }));
  root.add(cyl(0.1, 0.1, 0.08, mats.ledGreen, { pos: [2.04, 4.55, 2.06], rot: [Math.PI / 2, 0, 0], segments: 14 }));

  // ---------- heavier pigtail ----------
  addPigtail(root, mats, {
    origin: [1.45, 1.15, -1.94],
    out: [0.28, 0.05, -0.96],
    end: [3.7, 0.4, -3.55],
    sidePref: [0.45, 0.3, 0.84],
    bow: [0.12, 0.35, -0.25],
    spacing: 0.25,
    wireR: 0.09,
    grommetR: 0.32,
    plug: [1.35, 0.56, 0.78],
  });
  return root;
}

export function buildTiltServo(servoId: string, mats: MaterialLib): THREE.Group {
  const high = isHighTorque(servoId);
  const root = tag(new THREE.Group(), 'servo-tilt');
  root.name = high ? 'tilt-servo-highTorque' : 'tilt-servo-sts3215';
  const RX = [0, 0, Math.PI / 2] as Vec3; // cylinder axis along X

  if (!high) {
    // ---------- arm interface boss + socket screws (arm face local x = -0.2) ----------
    root.add(cyl(2.25, 2.25, 0.3, mats.darkSteel, { pos: [-0.05, 0, 0], rot: RX, segments: 36 }));
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addScrew(root, 0.1, sy * 1.34, sz * 1.34, { axis: '-x', size: 0.22, headMat: mats.steel, shaftMat: mats.steel });
      }
    }
    // long standoffs between arm boss and bracket plate
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        root.add(cyl(0.22, 0.22, 1.2, mats.darkSteel, { pos: [0.4, sy * 2.14, sz * 1.64], rot: RX, segments: 16 }));
      }
    }
    // dark-steel bracket plate, then ears + 4x M3 screws
    root.add(rbox(0.28, 5.2, 4.2, mats.darkSteel, 0.18, { pos: [1.15, 0, 0] }));
    root.add(rbox(0.26, 0.9, 2.0, mats.blackPolymer, 0.08, { pos: [1.42, 2.05, 0] }));
    root.add(rbox(0.26, 0.9, 2.0, mats.blackPolymer, 0.08, { pos: [1.42, -2.05, 0] }));
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addScrew(root, 1.55, sy * 2.05, sz * 0.6, { axis: '-x', size: 0.2, headMat: mats.steel, shaftMat: mats.steel });
      }
    }

    // ---------- output shaft + horn overlapping the arm (x -0.8..0.4) ----------
    root.add(cyl(0.32, 0.32, 0.9, mats.chrome, { pos: [-0.1, 0, 0], rot: RX, segments: 22 }));
    root.add(cyl(1.15, 1.15, 0.22, mats.aluminum, { pos: [-0.3, 0, 0], rot: RX, segments: 32 }));
    root.add(rbox(0.16, 2.6, 0.34, mats.aluminum, 0.05, { pos: [-0.5, 0, 0] }));
    root.add(rbox(0.16, 0.34, 2.6, mats.aluminum, 0.05, { pos: [-0.5, 0, 0] }));
    root.add(cyl(0.52, 0.56, 0.3, mats.chrome, { pos: [-0.66, 0, 0], rot: RX, segments: 26 }));
    root.add(cyl(0.2, 0.2, 0.1, mats.steel, { pos: [-0.84, 0, 0], rot: RX, segments: 6 }));
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addScrew(root, -0.41, sy * 0.56, sz * 0.56, { axis: '-x', size: 0.15, headMat: mats.darkSteel });
      }
    }

    // ---------- gearbox housing (x 0.2..1.4) ----------
    root.add(cyl(1.6, 1.7, 1.2, mats.blackPolymer, { pos: [0.8, 0, 0], rot: RX, segments: 36 }));
    root.add(cyl(1.72, 1.72, 0.14, mats.gunmetal, { pos: [0.27, 0, 0], rot: RX, segments: 36 }));
    // brass gear peek on the side of the housing (front +Z)
    root.add(cyl(0.3, 0.3, 0.18, mats.brass, { pos: [0.78, 0.52, 1.46], rot: [Math.PI / 2, 0, 0], segments: 22 }));
    root.add(cyl(0.17, 0.17, 0.22, mats.gunmetal, { pos: [0.78, 0.52, 1.48], rot: [Math.PI / 2, 0, 0], segments: 14 }));

    // ---------- PA+GF body 3.0 x 3.6 x 2.5 (x 1.3..4.3) ----------
    root.add(rbox(3.0, 3.6, 2.5, mats.blackPolymer, 0.28, { pos: [2.8, 0, 0] }));
    root.add(rbox(0.07, 3.64, 2.54, mats.polymerGray, 0.03, { pos: [3.62, 0, 0] }));

    // ---------- outer (+X) label face ----------
    root.add(rbox(0.1, 3.05, 2.16, mats.polymerDark, 0.08, { pos: [4.31, 0.05, 0] }));
    root.add(box(0.06, 0.22, 2.14, mats.blueMetal, { pos: [4.375, 1.42, 0] }));
    root.add(
      labelPlane('STS3215', {
        width: 2.0,
        height: 0.62,
        fontSize: 100,
        weight: 800,
        color: '#f4f7fa',
        pos: [4.385, 0.92, 0],
        rot: [0, Math.PI / 2, 0],
        texWidth: 512,
      }),
    );
    root.add(
      labelPlane('BUS SERVO · 7.4V', {
        width: 2.0,
        height: 0.3,
        fontSize: 46,
        weight: 600,
        color: '#c9d8e8',
        pos: [4.385, 0.4, 0],
        rot: [0, Math.PI / 2, 0],
        texWidth: 512,
      }),
    );
    root.add(box(0.05, 0.05, 2.0, mats.safetyOrange, { pos: [4.375, 0.14, 0] }));
    root.add(
      labelPlane('ID 2 · TILT', {
        width: 1.8,
        height: 0.42,
        fontSize: 50,
        weight: 800,
        color: '#ffffff',
        bg: '#d95b18',
        pos: [4.385, -0.32, 0],
        rot: [0, Math.PI / 2, 0],
        texWidth: 512,
      }),
    );
    // LED + tiny "BUS" dot detail under the ID tag
    root.add(cyl(0.15, 0.15, 0.06, mats.pcbBlack, { pos: [4.37, -1.0, 0.55], rot: RX, segments: 16 }));
    root.add(cyl(0.08, 0.08, 0.08, mats.ledGreen, { pos: [4.40, -1.0, 0.55], rot: RX, segments: 14 }));

    // ---------- pigtail exiting bottom/rear ----------
    addPigtail(root, mats, {
      origin: [3.05, -1.82, -0.6],
      out: [0.1, -0.95, -0.25],
      end: [3.35, -3.45, -1.35],
      sidePref: [1, 0, 0],
      bow: [0.15, -0.1, -0.35],
      spacing: 0.21,
      wireR: 0.07,
      grommetR: 0.26,
      plug: [1.15, 0.48, 0.68],
    });
    return root;
  }

  // ======================= HIGH-TORQUE TILT SERVO =======================
  // ---------- heavy arm boss + screws ----------
  root.add(cyl(2.5, 2.5, 0.36, mats.darkSteel, { pos: [-0.02, 0, 0], rot: RX, segments: 38 }));
  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addScrew(root, 0.16, sy * 1.5, sz * 1.5, { axis: '-x', size: 0.24, headMat: mats.steel, shaftMat: mats.steel });
    }
  }
  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) {
      root.add(cyl(0.26, 0.26, 1.42, mats.darkSteel, { pos: [0.53, sy * 2.56, sz * 2.0], rot: RX, segments: 16 }));
    }
  }
  // heavy bracket plate + ears + 4 bigger socket screws
  root.add(rbox(0.3, 6.0, 4.8, mats.darkSteel, 0.2, { pos: [1.37, 0, 0] }));
  root.add(rbox(0.3, 0.95, 2.2, mats.gunmetal, 0.08, { pos: [1.67, 2.45, 0] }));
  root.add(rbox(0.3, 0.95, 2.2, mats.gunmetal, 0.08, { pos: [1.67, -2.45, 0] }));
  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addScrew(root, 1.82, sy * 2.45, sz * 0.62, { axis: '-x', size: 0.23, headMat: mats.steel, shaftMat: mats.steel });
    }
  }

  // ---------- output shaft + larger horn (x -0.9..0.45) ----------
  root.add(cyl(0.4, 0.4, 1.1, mats.chrome, { pos: [-0.05, 0, 0], rot: RX, segments: 24 }));
  root.add(cyl(1.35, 1.35, 0.26, mats.aluminum, { pos: [-0.32, 0, 0], rot: RX, segments: 34 }));
  root.add(rbox(0.2, 3.1, 0.42, mats.aluminum, 0.06, { pos: [-0.56, 0, 0] }));
  root.add(rbox(0.2, 0.42, 3.1, mats.aluminum, 0.06, { pos: [-0.56, 0, 0] }));
  root.add(cyl(0.62, 0.68, 0.34, mats.chrome, { pos: [-0.78, 0, 0], rot: RX, segments: 28 }));
  root.add(cyl(0.24, 0.24, 0.12, mats.steel, { pos: [-0.96, 0, 0], rot: RX, segments: 6 }));
  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addScrew(root, -0.45, sy * 0.68, sz * 0.68, { axis: '-x', size: 0.18, headMat: mats.darkSteel });
    }
  }

  // ---------- gunmetal gearbox housing (x 0.4..1.5) ----------
  root.add(cyl(1.85, 1.95, 1.1, mats.gunmetal, { pos: [0.95, 0, 0], rot: RX, segments: 38 }));
  root.add(cyl(1.98, 1.98, 0.18, mats.chrome, { pos: [0.47, 0, 0], rot: RX, segments: 38 }));
  root.add(cyl(0.38, 0.38, 0.2, mats.brass, { pos: [0.95, 0.62, 1.7], rot: [Math.PI / 2, 0, 0], segments: 22 }));
  root.add(cyl(0.22, 0.22, 0.24, mats.gunmetal, { pos: [0.95, 0.62, 1.72], rot: [Math.PI / 2, 0, 0], segments: 14 }));

  // ---------- finned gunmetal body 4.0 x 4.3 x 3.2 (x 1.5..5.42) ----------
  root.add(rbox(3.94, 4.3, 3.2, mats.gunmetal, 0.26, { pos: [3.46, 0, 0] }));
  for (let i = 0; i < 4; i++) {
    const z = -1.2 + i * 0.8;
    root.add(rbox(3.3, 0.2, 0.16, mats.castIron, 0.05, { pos: [3.42, 2.23, z] }));
    root.add(rbox(3.3, 0.2, 0.16, mats.castIron, 0.05, { pos: [3.42, -2.23, z] }));
    const y = -1.2 + i * 0.8;
    root.add(rbox(3.3, 0.16, 0.2, mats.castIron, 0.05, { pos: [3.42, y, 1.68] }));
    root.add(rbox(3.3, 0.16, 0.2, mats.castIron, 0.05, { pos: [3.42, y, -1.68] }));
  }
  // chrome end cap at +X
  root.add(rbox(0.42, 3.94, 2.84, mats.chrome, 0.3, { pos: [5.6, 0, 0] }));

  // ---------- outer (+X) label face on chrome cap ----------
  root.add(rbox(0.1, 3.3, 2.3, mats.pcbBlack, 0.1, { pos: [5.82, 0, 0] }));
  root.add(box(0.07, 0.22, 2.26, mats.safetyOrange, { pos: [5.885, 1.52, 0] }));
  root.add(
    labelPlane('HIGH-TORQUE\nBUS SERVO', {
      width: 2.2,
      height: 0.92,
      fontSize: 80,
      weight: 800,
      color: '#f4f7fa',
      pos: [5.895, 0.88, 0],
      rot: [0, Math.PI / 2, 0],
      texWidth: 768,
    }),
  );
  root.add(
    labelPlane('12V · 60kg·cm', {
      width: 2.1,
      height: 0.36,
      fontSize: 52,
      weight: 700,
      color: '#c9d8e8',
      pos: [5.895, 0.12, 0],
      rot: [0, Math.PI / 2, 0],
      texWidth: 512,
    }),
  );
  root.add(box(0.06, 0.05, 2.1, mats.safetyOrange, { pos: [5.885, -0.14, 0] }));
  root.add(
    labelPlane('ID 2 · TILT', {
      width: 2.0,
      height: 0.44,
      fontSize: 50,
      weight: 800,
      color: '#ffffff',
      bg: '#d95b18',
      pos: [5.895, -0.52, 0],
      rot: [0, Math.PI / 2, 0],
      texWidth: 512,
    }),
  );
  root.add(cyl(0.17, 0.17, 0.06, mats.pcbBlack, { pos: [5.88, -1.22, 0.62], rot: RX, segments: 16 }));
  root.add(cyl(0.09, 0.09, 0.08, mats.ledGreen, { pos: [5.91, -1.22, 0.62], rot: RX, segments: 14 }));

  // ---------- heavier pigtail exiting bottom/rear ----------
  addPigtail(root, mats, {
    origin: [3.4, -2.16, -0.9],
    out: [0.1, -0.95, -0.3],
    end: [3.75, -3.95, -1.75],
    sidePref: [1, 0, 0],
    bow: [0.15, -0.1, -0.4],
    spacing: 0.25,
    wireR: 0.09,
    grommetR: 0.32,
    plug: [1.35, 0.56, 0.78],
  });
  return root;
}
