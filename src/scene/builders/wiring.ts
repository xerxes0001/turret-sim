import * as THREE from 'three';
import { LAYOUT } from '../layout';
import { box, cyl, labelPlane, rbox, tag, torus, tube, type Vec3 } from './helpers';
import type { MaterialLib } from '../materials';
import type { TurretConfig } from '../../config/hardware';

export interface FlowDef {
  id: string;
  kind: 'power' | 'data' | 'bus';
  space: 'world' | 'pan' | 'tilt';
  points: Vec3[];
  color: string;
  speed: number;
  count: number;
  componentId?: 'wiring-power' | 'cables-usb' | 'wiring-servo';
}

export interface WiringBuild {
  staticGroup: THREE.Group;
  panGroup: THREE.Group;
  tiltGroup: THREE.Group;
  flows: FlowDef[];
}

const copy = (p: readonly [number, number, number]): Vec3 => [p[0], p[1], p[2]];

/** Offset polyline points sideways (perpendicular to local tangent) by `amount`. */
function offsetPoints(points: Vec3[], amount: number): Vec3[] {
  return points.map((p, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const tz = next[2] - prev[2];
    const ref: Vec3 = Math.abs(tz) > Math.abs(tx) && Math.abs(tz) > Math.abs(ty) ? [0, 1, 0] : [0, 0, 1];
    let sx = ty * ref[2] - tz * ref[1];
    let sy = tz * ref[0] - tx * ref[2];
    let sz = tx * ref[1] - ty * ref[0];
    const len = Math.hypot(sx, sy, sz);
    if (len < 1e-4) {
      sx = 1;
      sy = 0;
      sz = 0;
    } else {
      sx /= len;
      sy /= len;
      sz /= len;
    }
    return [p[0] + sx * amount, p[1] + sy * amount, p[2] + sz * amount] as Vec3;
  });
}

function wirePair(parent: THREE.Object3D, points: Vec3[], radius: number, sep: number, mats: MaterialLib): void {
  parent.add(tube(offsetPoints(points, sep / 2), radius, mats.wireRed));
  parent.add(tube(offsetPoints(points, -sep / 2), radius, mats.wireBlack));
}

/** 3-wire servo-bus ribbon: red VCC / black GND / white DATA, ±0.17 cm offsets. */
function ribbon3(parent: THREE.Object3D, points: Vec3[], mats: MaterialLib, radius = 0.085): void {
  const cols = [mats.wireRed, mats.wireBlack, mats.wireWhite];
  const offs = [-0.17, 0, 0.17];
  cols.forEach((m, i) => parent.add(tube(offsetPoints(points, offs[i]), radius, m)));
}

function orientFrom(obj: THREE.Object3D, from: THREE.Vector3, dir: Vec3): void {
  const d = new THREE.Vector3(...dir);
  if (d.lengthSq() < 1e-8) return;
  d.normalize();
  obj.quaternion.setFromUnitVectors(from, d);
}

/** Cable tie: small torus ring around a bundle, plane perpendicular to bundle direction. */
function cableTie(parent: THREE.Object3D, pos: Vec3, dir: Vec3, mats: MaterialLib, radius = 0.44, tubeR = 0.07): void {
  const t = torus(radius, tubeR, mats.blackPolymer, { pos });
  orientFrom(t, new THREE.Vector3(0, 0, 1), dir);
  parent.add(t);
}

/** Braided-sleeve end ring. */
function sleeveRing(parent: THREE.Object3D, pos: Vec3, dir: Vec3, mats: MaterialLib): void {
  const t = torus(0.4, 0.09, mats.blackPolymer, { pos });
  orientFrom(t, new THREE.Vector3(0, 0, 1), dir);
  parent.add(t);
}

function labelFlag(parent: THREE.Object3D, text: string, pos: Vec3, rotX = -0.3, rotY = 0.55, w = 2.2, h = 0.7): void {
  parent.add(
    labelPlane(text, {
      width: w,
      height: h,
      pos,
      rot: [rotX, rotY, 0],
      bg: '#ece7d9',
      color: '#191c1f',
      border: '#3a3f45',
      font: 'mono',
    }),
  );
}

/** White 3-pin servo-bus plug: housing + 3 gold pins at local +Z, wire entry at local −Z. Caller tags it. */
function threePinPlug(mats: MaterialLib, pos: Vec3, rot: Vec3): THREE.Group {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.rotation.set(...rot);
  g.add(box(1.85, 0.85, 0.85, mats.plasticWhite));
  g.add(box(0.5, 0.22, 0.3, mats.plasticWhite, { pos: [0, 0.52, -0.05] }));
  g.add(box(1.5, 0.6, 0.35, mats.blackPolymer, { pos: [0, 0, -0.55] }));
  for (const x of [-0.55, 0, 0.55]) {
    g.add(box(0.2, 0.38, 0.32, mats.gold, { pos: [x, 0, 0.55] }));
  }
  return g;
}

/** Cable gland along local +Y (nut, dome, stub). Caller tags it. */
function cableGland(mats: MaterialLib, pos: Vec3, rot: Vec3): THREE.Group {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.rotation.set(...rot);
  g.add(cyl(0.46, 0.46, 0.5, mats.blackPolymer, { segments: 6 }));
  g.add(cyl(0.33, 0.42, 0.55, mats.polymerDark, { pos: [0, 0.45, 0] }));
  g.add(cyl(0.3, 0.3, 0.4, mats.rubber, { pos: [0, -0.42, 0] }));
  return g;
}

/** USB plug along local +Z (cable exit), insertion tongue at local −Z. Caller tags it. */
function usbPlug(mats: MaterialLib, pos: Vec3, rot: Vec3): THREE.Group {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.rotation.set(...rot);
  g.add(rbox(0.95, 0.4, 1.5, mats.darkSteel, 0.08));
  g.add(box(0.6, 0.12, 0.5, mats.gold, { pos: [0, 0, -0.85] }));
  g.add(box(1.05, 0.5, 0.5, mats.blackPolymer, { pos: [0, 0, 0.95] }));
  const radii = [0.3, 0.26, 0.22];
  radii.forEach((r, i) => {
    g.add(cyl(r, r, 0.45, mats.rubber, { rot: [Math.PI / 2, 0, 0], pos: [0, 0, 1.35 + i * 0.42] }));
  });
  return g;
}

export function buildWiring(mats: MaterialLib, config: TurretConfig): WiringBuild {
  const combined = config.servoInterface === 'esp32Adapter';
  const railV = config.servos === 'highTorque' ? '12V' : '7.4V';

  const staticGroup = new THREE.Group();
  const panGroup = new THREE.Group();
  const tiltGroup = new THREE.Group();
  const flows: FlowDef[] = [];

  // ============================================================ 1) static power loom
  const powerG = tag(new THREE.Group(), 'wiring-power');
  staticGroup.add(powerG);

  const powerRoute: Vec3[] = [
    copy(LAYOUT.psuOutPos),
    [19.3, 4.2, 8.45],
    [18.5, 0.9, 7.5],
    [15.5, 0.55, 7.0],
    [11.8, 2.2, 5.4],
    [9.2, 6.0, 4.15],
    [8.9, 10.5, 4.2],
    [8.95, 13.2, 4.5],
    [9.15, 15.4, 5.15],
    [9.1, 19.0, 5.0],
    [9.0, 21.5, 5.0],
    [9.0, 24.4, 5.2],
  ];
  wirePair(powerG, powerRoute, 0.17, 0.32, mats);

  // grey braided sleeves over three stretches
  const sleevePsu: Vec3[] = [[20.0, 7.15, 8.7], [19.35, 4.6, 8.5], [18.85, 2.4, 8.05]];
  const sleeveFloor: Vec3[] = [[18.7, 0.72, 7.55], [16.8, 0.58, 7.25], [15.2, 0.58, 6.95], [13.4, 1.15, 6.35]];
  const sleeveClimb: Vec3[] = [[9.2, 6.0, 4.15], [8.9, 10.5, 4.2], [8.95, 13.2, 4.5]];
  powerG.add(tube(sleevePsu, 0.4, mats.siliconeGray));
  powerG.add(tube(sleeveFloor, 0.4, mats.siliconeGray));
  powerG.add(tube(sleeveClimb, 0.4, mats.siliconeGray));
  sleeveRing(powerG, [19.9, 6.6, 8.66], [-0.2, -1, -0.08], mats);
  sleeveRing(powerG, [18.9, 2.7, 8.1], [-0.3, -1, -0.2], mats);
  sleeveRing(powerG, [18.45, 0.75, 7.5], [-1, 0, -0.15], mats);
  sleeveRing(powerG, [13.6, 1.05, 6.4], [-1, 0.25, -0.25], mats);
  sleeveRing(powerG, [9.2, 6.3, 4.16], [-0.08, 1, 0.02], mats);
  sleeveRing(powerG, [8.94, 13.0, 4.48], [0.05, 1, 0.12], mats);

  // PSU-end boots + brass ring terminals (nested connectors)
  const psuConn = tag(new THREE.Group(), 'connectors');
  powerG.add(psuConn);
  const bootDir: Vec3 = [-0.16, -0.98, -0.06];
  const redStart = offsetPoints(powerRoute, 0.16)[0];
  const blackStart = offsetPoints(powerRoute, -0.16)[0];
  const mkBoot = (start: Vec3, mat: THREE.Material): void => {
    const b = cyl(0.29, 0.35, 1.15, mat);
    b.position.set(start[0] + bootDir[0] * 0.4, start[1] + bootDir[1] * 0.4, start[2] + bootDir[2] * 0.4);
    orientFrom(b, new THREE.Vector3(0, 1, 0), bootDir);
    psuConn.add(b);
    const ring = torus(0.3, 0.09, mats.brass, { pos: [start[0] - bootDir[0] * 0.35, start[1] - bootDir[1] * 0.35, start[2] - bootDir[2] * 0.35] });
    orientFrom(ring, new THREE.Vector3(0, 0, 1), bootDir);
    psuConn.add(ring);
  };
  mkBoot(redStart, mats.wireRed);
  mkBoot(blackStart, mats.wireBlack);

  // cutoff bottom-left gland
  psuConn.add(cableGland(mats, [9.05, 24.1, 5.2], [Math.PI, 0, 0]));

  // cutoff -> e-stop jumper (exposed pair, bowed out)
  const cutToEstop: Vec3[] = [[12.2, 24.15, 4.9], [12.4, 23.4, 4.3], [12.2, 22.85, 4.55]];
  wirePair(powerG, cutToEstop, 0.15, 0.3, mats);
  psuConn.add(cableGland(mats, [12.2, 24.12, 4.9], [Math.PI, 0, 0]));
  psuConn.add(cableGland(mats, [12.2, 22.78, 4.62], [0, 0, 0]));

  // e-stop -> adapter power input (exposed pair)
  const estopToAdapter: Vec3[] = [
    [12.2, 16.35, 5.0],
    [11.7, 15.3, 4.55],
    [11.0, 14.9, 4.4],
    [8.8, 14.2, 4.6],
    [6.8, 14.4, 6.4],
    [5.2, 18.5, 7.4],
    [4.1, 21.3, 7.6],
    [3.45, 22.45, 7.75],
  ];
  wirePair(powerG, estopToAdapter, 0.17, 0.32, mats);
  psuConn.add(cableGland(mats, [12.2, 16.48, 5.0], [Math.PI, 0, 0]));

  // green 2-pin screw-terminal plug at adapter power input
  const pwrPlug = tag(new THREE.Group(), 'connectors');
  pwrPlug.position.set(3.35, 22.75, 7.6);
  pwrPlug.add(rbox(2.1, 1.05, 0.95, mats.wireGreen, 0.1));
  for (const sx of [-0.5, 0.5]) {
    pwrPlug.add(cyl(0.22, 0.22, 0.28, mats.chipSilver, { rot: [Math.PI / 2, 0, 0], pos: [sx, 0.05, 0.55] }));
    pwrPlug.add(box(0.34, 0.5, 0.3, mats.chipSilver, { pos: [sx, -0.55, 0.12] }));
  }
  powerG.add(pwrPlug);

  // cable ties
  cableTie(powerG, [19.35, 3.4, 8.45], [-0.18, -1, -0.08], mats, 0.44);
  cableTie(powerG, [18.1, 0.72, 7.45], [-1, 0, -0.18], mats, 0.5, 0.08);
  cableTie(powerG, [15.4, 0.68, 7.0], [-1, 0, -0.15], mats, 0.5, 0.08);
  cableTie(powerG, [8.92, 11.0, 4.28], [-0.05, 1, 0.06], mats, 0.5, 0.08);
  cableTie(powerG, [9.14, 15.4, 5.15], [0.09, 0.96, 0.28], mats, 0.44);
  cableTie(powerG, [8.45, 14.15, 4.95], [-0.85, 0.05, 0.5], mats, 0.44);

  // label flags
  labelFlag(powerG, `DC ${railV} +`, [19.9, 4.6, 8.95]);
  labelFlag(powerG, 'SERVO RAIL', [16.9, 1.55, 7.75]);
  labelFlag(powerG, '+', [9.9, 12.6, 4.8], -0.2, 0.55, 0.9, 0.7);
  labelFlag(powerG, '- GND', [7.55, 15.35, 6.95]);

  flows.push({
    id: 'pwr-main',
    kind: 'power',
    space: 'world',
    points: [
      copy(LAYOUT.psuOutPos),
      [19.3, 4.2, 8.45],
      [18.5, 0.9, 7.5],
      [15.5, 0.55, 7.0],
      [11.8, 2.2, 5.4],
      [8.9, 10.5, 4.2],
      [9.0, 21.5, 5.0],
      [9.0, 24.4, 5.2],
      [12.2, 24.0, 4.8],
      [12.2, 22.8, 4.7],
      [12.2, 16.4, 5.0],
      [8.8, 14.2, 4.6],
      [6.8, 14.4, 6.4],
      [5.2, 18.5, 7.4],
      copy(LAYOUT.adapterPowerInPos),
    ],
    color: '#ffb020',
    speed: 0.15,
    count: 10,
    componentId: 'wiring-power',
  });

  // ============================================================ 2) static USB host cable
  const usbG = tag(new THREE.Group(), 'cables-usb');
  staticGroup.add(usbG);

  const climb: Vec3[] = combined
    ? [[5.2, 13.8, 7.8], [3.4, 15.0, 8.1], [0.6, 16.8, 8.25], [-1.9, 18.7, 8.05], [-3.3, 19.8, 7.9]]
    : [[5.2, 13.8, 7.8], [3.2, 13.2, 8.1], [0.6, 13.8, 8.25], [-1.2, 14.6, 8.1], [-2.1, 15.6, 7.95]];
  const usbRoute: Vec3[] = [
    [31.0, 26.3, 24.05],
    [32.0, 24.6, 24.45],
    [33.6, 22.8, 24.35],
    [33.4, 18.5, 23.5],
    [33.2, 14.0, 22.8],
    [31.8, 7.0, 21.4],
    [31.0, 1.2, 20.0],
    [27.5, 0.45, 17.5],
    [20.0, 0.42, 12.0],
    [12.0, 0.42, 9.0],
    [7.2, 1.1, 7.7],
    [6.4, 8.5, 7.4],
    ...climb,
  ];
  usbG.add(tube(usbRoute, 0.23, mats.rubber));

  const usbConn = tag(new THREE.Group(), 'connectors');
  usbG.add(usbConn);
  // laptop side port plug (desk yaw +0.26 rad)
  usbConn.add(tag(usbPlug(mats, [32.47, 26.3, 23.64], [0, -1.31, 0]), 'connectors'));
  // controller-end plug
  if (combined) {
    usbConn.add(tag(usbPlug(mats, [-3.8, 21.15, 7.55], [1.2, 0, 0.1]), 'connectors'));
  } else {
    usbConn.add(tag(usbPlug(mats, [-2.3, 17.15, 7.5], [1.25, 0, 0.12]), 'connectors'));
  }
  // ferrite bead ~5 cm back from the controller plug
  const ferritePos: Vec3 = combined ? [-1.5, 18.35, 8.15] : [0.15, 13.75, 8.28];
  const ferriteDir: Vec3 = combined ? [-0.85, 0.5, -0.08] : [-0.9, 0.35, -0.1];
  const ferrite = cyl(0.45, 0.45, 1.7, mats.blackPolymer, { pos: ferritePos });
  orientFrom(ferrite, new THREE.Vector3(0, 1, 0), ferriteDir);
  usbG.add(ferrite);
  const ferriteRing = torus(0.45, 0.07, mats.polymerDark, { pos: ferritePos });
  orientFrom(ferriteRing, new THREE.Vector3(0, 0, 1), ferriteDir);
  usbG.add(ferriteRing);

  const usbFlowClimb: Vec3[] = combined
    ? [[5.2, 13.8, 7.8], [0.5, 17.0, 8.1], copy(LAYOUT.combinedUsbPos)]
    : [[5.2, 13.8, 7.8], [1.0, 14.5, 8.1], copy(LAYOUT.controllerUsbPos)];
  flows.push({
    id: 'usb-host',
    kind: 'data',
    space: 'world',
    points: [
      [33.0, 26.3, 23.5],
      [31.4, 25.2, 24.2],
      [33.2, 22.6, 24.3],
      [33.2, 14.0, 22.8],
      [31.0, 1.2, 20.0],
      [27.5, 0.45, 17.5],
      [20.0, 0.42, 12.0],
      [12.0, 0.42, 9.0],
      [6.4, 8.5, 7.4],
      ...usbFlowClimb,
    ],
    color: '#46ddff',
    speed: 0.17,
    count: 9,
    componentId: 'cables-usb',
  });

  if (!combined) {
    // short UART jumpers controller <-> adapter, with dupont housings
    const jumperMats = [mats.wireRed, mats.wireBlack, mats.wireOrange];
    const jx = [-0.9, -0.6, -0.3];
    jx.forEach((x, i) => {
      usbG.add(
        tube(
          [
            [x, 18.4, 6.95],
            [x + 0.18, 20.1, 7.65],
            [x + 0.12, 21.9, 7.65],
            [x, 23.0, 6.95],
          ],
          0.07,
          jumperMats[i],
        ),
      );
    });
    const dupont = (pos: Vec3): THREE.Group => {
      const g = new THREE.Group();
      g.position.set(...pos);
      g.rotation.set(0.45, 0, 0);
      g.add(box(1.05, 0.65, 0.55, mats.plasticWhite));
      for (const px of [-0.3, 0, 0.3]) g.add(box(0.13, 0.3, 0.13, mats.gold, { pos: [px, 0.4, 0] }));
      return g;
    };
    usbConn.add(tag(dupont([-0.6, 18.35, 6.9]), 'connectors'));
    usbConn.add(tag(dupont([-0.6, 23.05, 6.9]), 'connectors'));
    flows.push({
      id: 'usb-jump',
      kind: 'data',
      space: 'world',
      points: [
        [-0.6, 18.3, 6.9],
        [-0.45, 20.5, 7.6],
        [-0.6, 23.1, 6.9],
      ],
      color: '#46ddff',
      speed: 0.2,
      count: 3,
      componentId: 'cables-usb',
    });
  }

  // ============================================================ 3) static servo-bus trunk
  const busG = tag(new THREE.Group(), 'wiring-servo');
  staticGroup.add(busG);

  const busStart: Vec3 = combined ? copy(LAYOUT.combinedBusOutPos) : copy(LAYOUT.adapterBusOutPos);
  const busRoute: Vec3[] = combined
    ? [
        [3.8, 24.4, 7.85],
        [4.5, 26.6, 6.9],
        [5.4, 29.6, 5.5],
        [5.9, 32.2, 4.2],
        [5.2, 33.85, 3.2],
        [3.8, 35.6, 2.2],
        [3.0, 37.2, 1.7],
        [2.7, 39.4, 1.6],
        [2.6, 41.2, 1.6],
      ]
    : [
        [2.6, 26.2, 7.85],
        [3.6, 26.9, 7.2],
        [4.3, 27.4, 6.6],
        [5.6, 29.8, 5.4],
        [5.9, 32.2, 4.2],
        [5.2, 33.85, 3.2],
        [3.8, 35.6, 2.2],
        [3.0, 37.2, 1.7],
        [2.7, 39.4, 1.6],
        [2.6, 41.2, 1.6],
      ];
  ribbon3(busG, busRoute, mats, 0.085);

  const busConn = tag(new THREE.Group(), 'connectors');
  busG.add(busConn);
  // plug at the adapter bus socket (pins toward the board, −Z)
  busConn.add(tag(threePinPlug(mats, [busStart[0], busStart[1], busStart[2] + 0.72], [0, Math.PI, 0]), 'connectors'));
  // branch pigtail down into the pan-servo connector
  ribbon3(busG, [[2.95, 37.15, 1.72], [2.6, 37.0, 1.55], [2.35, 36.9, 1.48]], mats, 0.08);
  busConn.add(tag(threePinPlug(mats, [2.5, 36.95, 1.52], [0.2, -1.2, 0.15]), 'connectors'));

  cableTie(busG, [5.7, 30.8, 5.0], [0.1, 1, -0.25], mats, 0.34, 0.06);
  cableTie(busG, [5.1, 34.0, 3.1], [-0.5, 0.65, -0.3], mats, 0.34, 0.06);
  cableTie(busG, [2.85, 38.3, 1.65], [-0.1, 1, 0], mats, 0.34, 0.06);

  flows.push({
    id: 'bus-trunk',
    kind: 'bus',
    space: 'world',
    points: [busStart, ...busRoute.slice(1)],
    color: '#c39bff',
    speed: 0.16,
    count: 6,
    componentId: 'wiring-servo',
  });

  // ============================================================ 4) pan-head wiring (pan-local)
  const panBusG = tag(new THREE.Group(), 'wiring-servo');
  panGroup.add(panBusG);
  const panBusRoute: Vec3[] = [
    [2.6, -1.0, 1.6],
    [3.3, 1.6, 1.9],
    [5.3, 5.6, 2.7],
    [8.2, 10.2, 3.3],
    [11.3, 14.5, 2.6],
    [13.5, 16.0, 1.4],
    [15.6, 15.9, 0.3],
    [17.35, 15.7, -0.85],
  ];
  ribbon3(panBusG, panBusRoute, mats, 0.085);
  const panBusConn = tag(new THREE.Group(), 'connectors');
  panBusG.add(panBusConn);
  panBusConn.add(tag(threePinPlug(mats, [17.55, 15.8, -0.95], [-1.2, 0, 0.25]), 'connectors'));
  cableTie(panBusG, [5.3, 5.6, 2.7], [0.45, 0.85, 0.15], mats, 0.34, 0.06);
  cableTie(panBusG, [8.2, 10.2, 3.3], [0.5, 0.8, -0.05], mats, 0.34, 0.06);
  cableTie(panBusG, [13.5, 16.0, 1.4], [0.55, 0.15, -0.35], mats, 0.34, 0.06);
  flows.push({
    id: 'bus-pan',
    kind: 'bus',
    space: 'pan',
    points: panBusRoute.map((p) => [...p] as Vec3),
    color: '#c39bff',
    speed: 0.16,
    count: 6,
    componentId: 'wiring-servo',
  });

  const panUsbG = tag(new THREE.Group(), 'cables-usb');
  panGroup.add(panUsbG);
  const panUsbRoute: Vec3[] = [
    [2.2, 18.3, -1.6],
    [1.4, 18.7, -3.0],
    [0.2, 17.3, -3.2],
    [-2.6, 16.1, -2.8],
    [-6.2, 15.6, -2.4],
    [-10.4, 15.1, -2.1],
    [-13.6, 15.0, -1.7],
    [-14.85, 14.6, -1.05],
  ];
  panUsbG.add(tube(panUsbRoute, 0.19, mats.rubber));
  const panUsbConn = tag(new THREE.Group(), 'connectors');
  panUsbG.add(panUsbConn);
  // ribbed gland on the electronics-box +X face
  panUsbConn.add(tag(cableGland(mats, [-15.3, 14.6, -1.0], [0, 0, -Math.PI / 2]), 'connectors'));
  // tilt-axis junction/bulkhead box at the pan end of the camera run
  const junction = new THREE.Group();
  junction.position.set(2.3, 18.35, -1.72);
  junction.rotation.set(0.15, 0.25, 0);
  junction.add(rbox(1.0, 1.0, 1.25, mats.blackPolymer, 0.12));
  junction.add(cyl(0.3, 0.3, 0.5, mats.polymerDark, { rot: [Math.PI / 2, 0, 0], pos: [0, 0, -0.8] }));
  panUsbConn.add(tag(junction, 'connectors'));
  cableTie(panUsbG, [-6.2, 15.6, -2.4], [-1, 0, 0.08], mats, 0.3, 0.06);
  cableTie(panUsbG, [-12.2, 15.05, -1.95], [-1, -0.03, 0.18], mats, 0.3, 0.06);
  flows.push({
    id: 'usb-cam-pan',
    kind: 'data',
    space: 'pan',
    points: panUsbRoute.map((p) => [...p] as Vec3),
    color: '#46ddff',
    speed: 0.16,
    count: 6,
    componentId: 'cables-usb',
  });

  // ============================================================ 5) tilt wiring (tilt-local)
  const tiltUsbG = tag(new THREE.Group(), 'cables-usb');
  tiltGroup.add(tiltUsbG);
  const webcam = config.camera === 'webcam';
  const tiltRoute: Vec3[] = webcam
    ? [
        [0.6, 11.9, 4.5],
        [1.5, 11.3, 3.3],
        [1.6, 10.2, 1.7],
        [0.8, 8.8, -0.6],
        [1.3, 7.0, -2.2],
        [2.2, 4.4, -2.4],
        [2.3, 2.2, -2.0],
        [2.2, 0.6, -1.65],
      ]
    : [
        [0.6, 11.9, 3.2],
        [1.5, 11.4, 2.9],
        [1.6, 10.2, 1.6],
        [0.8, 8.8, -0.6],
        [1.3, 7.0, -2.2],
        [2.2, 4.4, -2.4],
        [2.3, 2.2, -2.0],
        [2.2, 0.6, -1.65],
      ];
  tiltUsbG.add(tube(tiltRoute, 0.17, mats.rubber));
  const tiltConn = tag(new THREE.Group(), 'connectors');
  tiltUsbG.add(tiltConn);
  // strain relief at the camera rear
  const srDir: Vec3 = [tiltRoute[1][0] - tiltRoute[0][0], tiltRoute[1][1] - tiltRoute[0][1], tiltRoute[1][2] - tiltRoute[0][2]];
  const srLen = Math.hypot(...srDir) || 1;
  const sr = cyl(0.27, 0.31, 1.0, mats.blackPolymer, {
    pos: [
      tiltRoute[0][0] + (srDir[0] / srLen) * 0.35,
      tiltRoute[0][1] + (srDir[1] / srLen) * 0.35,
      tiltRoute[0][2] + (srDir[2] / srLen) * 0.35,
    ],
  });
  orientFrom(sr, new THREE.Vector3(0, 1, 0), srDir);
  tiltConn.add(tag(sr, 'connectors'));
  // bulkhead connector at the tilt axis (mates with the pan-side junction)
  const bulk = new THREE.Group();
  bulk.add(cyl(0.4, 0.4, 1.0, mats.darkSteel, { pos: [2.2, 0.8, -1.68] }));
  bulk.add(cyl(0.52, 0.52, 0.4, mats.blackPolymer, { segments: 6, pos: [2.2, 1.3, -1.68] }));
  bulk.add(box(0.95, 0.7, 0.95, mats.plasticWhite, { pos: [2.2, 0.35, -1.62], rot: [0.15, 0, 0] }));
  tiltConn.add(tag(bulk, 'connectors'));
  cableTie(tiltUsbG, [1.95, 5.6, -2.35], [0.2, -1, 0.05], mats, 0.27, 0.06);
  flows.push({
    id: 'usb-cam-tilt',
    kind: 'data',
    space: 'tilt',
    points: tiltRoute.map((p) => [...p] as Vec3),
    color: '#46ddff',
    speed: 0.16,
    count: 5,
    componentId: 'cables-usb',
  });

  // ============================================================ 6) standalone connector kit
  const kitG = tag(new THREE.Group(), 'connectors');
  staticGroup.add(kitG);
  // backing rail clipped to the console plate
  kitG.add(box(2.6, 1.3, 0.18, mats.polymerDark, { pos: [9.6, 15.25, 3.62] }));

  // 2x WAGO-style lever nuts
  for (const wx of [8.65, 9.35]) {
    const wago = new THREE.Group();
    wago.position.set(wx, 15.55, 4.15);
    wago.add(box(0.62, 0.72, 0.6, mats.safetyOrange));
    wago.add(box(0.44, 0.2, 0.42, mats.plasticWhite, { pos: [0, 0.42, 0.02], rot: [-0.5, 0, 0] }));
    wago.add(box(0.3, 0.3, 0.08, mats.blackPolymer, { pos: [0, -0.05, 0.32] }));
    kitG.add(wago);
  }

  // spare XT60 pair + short loop
  const xtMale = new THREE.Group();
  xtMale.position.set(10.28, 15.5, 4.0);
  xtMale.rotation.set(0, 0.15, 0);
  xtMale.add(rbox(0.7, 0.85, 0.55, mats.yellowSafety, 0.1));
  for (const bx of [-0.18, 0.18]) xtMale.add(box(0.16, 0.4, 0.35, mats.gold, { pos: [bx, 0, 0.42] }));
  kitG.add(xtMale);
  const xtFemale = new THREE.Group();
  xtFemale.position.set(10.28, 15.52, 4.68);
  xtFemale.rotation.set(0, -0.15, 0);
  xtFemale.add(rbox(0.7, 0.85, 0.55, mats.blackPolymer, 0.1));
  for (const bx of [-0.18, 0.18]) xtFemale.add(box(0.2, 0.44, 0.08, mats.blackPolymer, { pos: [bx, 0, 0.3] }));
  kitG.add(xtFemale);
  kitG.add(tube([[10.1, 15.05, 4.05], [10.05, 14.75, 4.35], [10.45, 15.05, 4.6]], 0.09, mats.wireRed));

  // JST-XH balance plug
  const jst = new THREE.Group();
  jst.position.set(8.65, 14.95, 4.35);
  jst.rotation.set(0, 0.3, 0);
  jst.add(box(0.95, 0.42, 0.5, mats.plasticWhite));
  for (const px of [-0.3, 0, 0.3]) jst.add(box(0.13, 0.2, 0.3, mats.gold, { pos: [px, 0, 0.38] }));
  kitG.add(jst);
  kitG.add(tube([[8.65, 14.8, 4.5], [8.82, 14.68, 4.68]], 0.06, mats.wireWhite));

  // 2x spare white 3-pin servo connectors with jumper loops
  const spareServo = (pos: Vec3, rotY: number, mat: THREE.Material, loop: Vec3[]): void => {
    const g = new THREE.Group();
    g.position.set(...pos);
    g.rotation.set(0, rotY, 0);
    g.add(box(1.35, 0.6, 0.6, mats.plasticWhite));
    for (const px of [-0.42, 0, 0.42]) g.add(box(0.16, 0.3, 0.3, mats.gold, { pos: [px, 0, 0.42] }));
    kitG.add(g);
    kitG.add(tube(loop, 0.07, mat));
  };
  spareServo([9.45, 14.95, 4.3], 0.25, mats.wireBlack, [[9.2, 14.7, 4.35], [9.35, 14.62, 4.6], [9.7, 14.72, 4.55]]);
  spareServo([10.2, 14.92, 4.3], -0.35, mats.wireRed, [[10.0, 14.68, 4.35], [10.15, 14.6, 4.58], [10.45, 14.7, 4.5]]);

  labelFlag(kitG, 'CONNECTOR KIT', [9.55, 15.86, 4.55], -0.25, 0.45, 2.0, 0.5);

  return { staticGroup, panGroup, tiltGroup, flows };
}
