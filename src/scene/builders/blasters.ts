import * as THREE from 'three';
import type { MaterialLib } from '../materials';
import {
  addBolt,
  addScrew,
  box,
  cyl,
  extrude,
  labelPlane,
  lathe,
  rbox,
  setDefaultScrewMaterial,
  sphere,
  tag,
  torus,
  tube,
  type Vec3,
} from './helpers';

/**
 * Inert blaster props for the tilt cradle. Static geometry only:
 * triggers, barrels, flywheels, pumps, springs and the light/laser module
 * are decorative moulded shapes with no linkage, power source, air path
 * or projectiles, and nothing in this file animates or emits light.
 *
 * Shared local convention: origin = cradle mount reference near the
 * underside just ahead of the trigger guard, +Z muzzle, +Y up, +X right,
 * 1 unit = 1 cm. Every prop has a top rail whose top is at y ≈ +4.3
 * (z +1.5..+6.8, x centred) for the camera bracket foot, and a flat
 * underside contact pad around y −1.2..−0.4 (z −3..+4) for the clamp.
 */

function put<T extends THREE.Object3D>(parent: THREE.Object3D, obj: T): T {
  parent.add(obj);
  return obj;
}

/** Picatinny-style top rail: cross bars with notches between them, top at y = 4.3. */
function addTopRail(parent: THREE.Object3D, mats: MaterialLib): void {
  put(parent, box(2.3, 0.34, 5.3, mats.darkSteel, { pos: [0, 4.0, 4.15] }));
  for (let i = 0; i < 6; i++) {
    put(parent, box(2.55, 0.26, 0.5, mats.blackAnodized, { pos: [0, 4.17, 1.95 + i * 0.88] }));
  }
  // Side lips of the rail channel.
  put(parent, box(0.16, 0.3, 5.3, mats.gunmetal, { pos: [1.22, 4.02, 4.15] }));
  put(parent, box(0.16, 0.3, 5.3, mats.gunmetal, { pos: [-1.22, 4.02, 4.15] }));
}

/** Sealed decorative muzzle bore facing +Z: outer barrel, rim ring, dark recess. */
function addBoreZ(
  parent: THREE.Object3D,
  mats: MaterialLib,
  x: number,
  y: number,
  zCentre: number,
  len: number,
  rOuter: number,
  outerMat: THREE.Material,
): void {
  put(parent, cyl(rOuter, rOuter, len, outerMat, { pos: [x, y, zCentre], rot: [Math.PI / 2, 0, 0] }));
  put(parent, torus(rOuter * 0.84, rOuter * 0.17, mats.darkSteel, { pos: [x, y, zCentre + len / 2] }));
  put(parent, cyl(rOuter * 0.6, rOuter * 0.6, 0.2, mats.rubber, { pos: [x, y, zCentre + len / 2 - 0.04], rot: [Math.PI / 2, 0, 0] }));
}

/** One socket screw on a side face; side = +1 for the +X face, −1 for the −X face. */
function sideScrew(parent: THREE.Object3D, mats: MaterialLib, x: number, y: number, z: number, side: number, size = 0.3): void {
  if (side >= 0) addScrew(parent, x, y, z, { axis: '-x', size, headMat: mats.darkSteel });
  else addScrew(parent, x, y, z, { axis: '+x', size, headMat: mats.darkSteel });
}

/** One hex bolt on a side face (no shaft, keeps mesh count low). */
function sideBolt(parent: THREE.Object3D, mats: MaterialLib, x: number, y: number, z: number, side: number, size = 0.34): void {
  if (side >= 0) addBolt(parent, x, y, z, { axis: '-x', size, mat: mats.steel, shaft: false });
  else addBolt(parent, x, y, z, { axis: '+x', size, mat: mats.steel, shaft: false });
}

/**
 * Printed decal. Faces +X for side=1, −X for side=−1, +Z for side=0.
 * Skipped entirely when there is no DOM (headless Node checks).
 */
function decal(
  parent: THREE.Object3D,
  text: string,
  w: number,
  h: number,
  pos: Vec3,
  side: number,
  fontSize = 92,
): void {
  if (typeof document === 'undefined') return;
  const rot: Vec3 = side > 0 ? [0, Math.PI / 2, 0] : side < 0 ? [0, -Math.PI / 2, 0] : [0, 0, 0];
  put(parent, labelPlane(text, { width: w, height: h, pos, rot, texWidth: 1024, fontSize, color: '#e8edf2' }));
}

/**
 * Extruded trigger-guard loop in the YZ plane. Shape X is −Z (the mesh is
 * rotated Y 90°, mapping shape +X onto world −Z and extrusion onto +X).
 */
function addTriggerGuard(
  parent: THREE.Object3D,
  mat: THREE.Material,
  zFront: number,
  zRear: number,
  bottomY: number,
  thickness: number,
): void {
  const topY = -0.8;
  const holeTopY = bottomY + 1.15;
  const holeBottomY = bottomY + 0.55;
  const shape = new THREE.Shape();
  shape.moveTo(-zFront, topY);
  shape.lineTo(-zRear, topY);
  shape.lineTo(-zRear, bottomY + 0.35);
  shape.quadraticCurveTo(-zRear, bottomY, -zRear + 0.35, bottomY);
  shape.lineTo(-zFront + 0.35, bottomY);
  shape.quadraticCurveTo(-zFront, bottomY, -zFront, bottomY + 0.35);
  shape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-(zFront - 0.55), holeTopY);
  hole.lineTo(-(zRear + 0.55), holeTopY);
  hole.lineTo(-(zRear + 0.55), holeBottomY);
  hole.lineTo(-(zFront - 0.55), holeBottomY);
  hole.closePath();
  shape.holes.push(hole);
  put(parent, extrude(shape, thickness, mat, { rot: [0, Math.PI / 2, 0], bevel: 0.07 }));
}

/** Static, locked trigger: a curved dark blade with no linkage (decorative only). */
function addStaticTrigger(parent: THREE.Object3D, mat: THREE.Material, zTop: number, width = 0.26): void {
  put(parent, tube([[0, 0.9, zTop], [0, 0.0, zTop - 0.35], [0, -0.9, zTop - 0.95], [0, -1.6, zTop - 1.55]], width, mat));
}

// ---------------------------------------------------------------------------
// 1) pistolProp — photo-style black spring pistol rendered inert.
//    Trigger, slide, barrel crown and laser lenses are all decorative:
//    no firing mechanism, no spring action, no emitter, no projectiles.
// ---------------------------------------------------------------------------
function buildPistol(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();
  g.name = 'pistolProp';

  // --- Slide (gunmetal) ---------------------------------------------------
  put(g, rbox(3.0, 1.9, 18.5, mats.gunmetal, 0.32, { pos: [0, 3.15, 4.25] })); // y 2.2..4.1, z −5..13.5
  put(g, box(3.06, 0.1, 18.4, mats.blackAnodized, { pos: [0, 2.24, 4.25] })); // slide/frame seam line
  put(g, rbox(2.9, 1.35, 2.6, mats.gunmetal, 0.3, { pos: [0, 3.5, 13.5], rot: [0.38, 0, 0] })); // angled front nose
  put(g, box(2.7, 1.7, 0.28, mats.darkSteel, { pos: [0, 3.15, -5.05] })); // rear plate
  // Side panels breaking up the slide flanks.
  put(g, rbox(0.12, 0.95, 9.5, mats.blackAnodized, 0.05, { pos: [1.52, 3.0, 6.4] }));
  put(g, rbox(0.12, 0.95, 9.5, mats.blackAnodized, 0.05, { pos: [-1.52, 3.0, 6.4] }));
  // Serrations: thin ridges near rear and front of the slide, both sides.
  for (const s of [1, -1] as const) {
    for (let i = 0; i < 6; i++) {
      put(g, box(0.1, 1.45, 0.3, mats.blackAnodized, { pos: [s * 1.52, 3.15, -4.1 + i * 0.48], rot: [-0.18, 0, 0] }));
    }
    for (let i = 0; i < 3; i++) {
      put(g, box(0.1, 1.3, 0.3, mats.blackAnodized, { pos: [s * 1.52, 3.2, 11.1 + i * 0.48] }));
    }
  }
  // Ejection port: dark inset with a chamber block showing inside.
  put(g, box(0.12, 0.85, 3.4, mats.rubber, { pos: [1.52, 3.5, 1.6] }));
  put(g, box(0.14, 0.5, 1.7, mats.steel, { pos: [1.55, 3.3, 1.9] }));
  put(g, box(0.1, 0.7, 2.6, mats.rubber, { pos: [-1.52, 3.45, 1.8] }));
  // Iron sights (rear at z −4.3, front at z +12.8 — clear of the rail zone).
  put(g, box(1.9, 0.28, 0.9, mats.blackAnodized, { pos: [0, 4.18, -4.3] }));
  put(g, box(0.36, 0.55, 0.32, mats.blackAnodized, { pos: [0.68, 4.55, -4.3] }));
  put(g, box(0.36, 0.55, 0.32, mats.blackAnodized, { pos: [-0.68, 4.55, -4.3] }));
  put(g, box(0.28, 0.6, 0.36, mats.blackAnodized, { pos: [0, 4.4, 12.8] }));
  // Muzzle: protruding barrel crown with sealed dark bore + recoil guide rod.
  // The crown extends to z ≈17.4, ahead of the laser module face (z 15.3).
  addBoreZ(g, mats, 0, 3.25, 15.6, 3.6, 0.55, mats.gunmetal);
  put(g, cyl(0.68, 0.68, 0.5, mats.darkSteel, { pos: [0, 3.25, 16.2], rot: [Math.PI / 2, 0, 0] })); // crown collar
  put(g, cyl(0.17, 0.17, 2.6, mats.chrome, { pos: [0, 2.5, 15.2], rot: [Math.PI / 2, 0, 0] }));
  put(g, cyl(0.3, 0.3, 0.18, mats.darkSteel, { pos: [0, 2.5, 16.5], rot: [Math.PI / 2, 0, 0] }));

  // --- Top accessory rail (camera bracket clamps here, top at y 4.3) -------
  addTopRail(g, mats);

  // --- Frame (matte black polymer lower receiver) -------------------------
  put(g, rbox(2.9, 3.4, 18.0, mats.blackPolymer, 0.3, { pos: [0, 0.5, 4.5] })); // y −1.2..2.2 — flat underside = cradle contact pad
  put(g, rbox(2.7, 1.3, 6.5, mats.polymerDark, 0.25, { pos: [0, -0.55, 10.4] })); // dust cover
  put(g, rbox(2.6, 1.0, 2.4, mats.blackPolymer, 0.35, { pos: [0, 1.35, -5.3], rot: [-0.22, 0, 0] })); // beavertail
  // Hammer at the rear (static, decorative).
  put(g, rbox(0.75, 1.5, 0.5, mats.darkSteel, 0.15, { pos: [0, 2.5, -5.7], rot: [0.5, 0, 0] }));
  put(g, box(0.8, 0.35, 0.7, mats.gunmetal, { pos: [0, 3.15, -6.05], rot: [0.5, 0, 0] }));
  // Controls: slide stop, takedown lever, mag release, pins.
  put(g, box(0.14, 0.36, 1.7, mats.steel, { pos: [1.48, 1.55, -1.0] }));
  put(g, box(0.14, 0.3, 1.25, mats.darkSteel, { pos: [1.48, 1.25, 2.6] }));
  put(g, box(0.12, 0.3, 1.4, mats.darkSteel, { pos: [-1.48, 1.5, -0.6] }));
  put(g, cyl(0.34, 0.34, 0.18, mats.blackAnodized, { pos: [1.48, 0.25, -1.9], rot: [0, 0, -Math.PI / 2] }));
  put(g, cyl(0.2, 0.2, 3.0, mats.steel, { pos: [0, 1.85, 3.2], rot: [0, 0, Math.PI / 2] }));
  put(g, cyl(0.2, 0.2, 3.0, mats.steel, { pos: [0, 0.7, -3.4], rot: [0, 0, Math.PI / 2] }));
  // Integral under-barrel accessory rail (forward, clear of the clamp zone).
  put(g, box(2.0, 0.32, 3.2, mats.darkSteel, { pos: [0, -1.32, 9.2] }));
  put(g, box(2.15, 0.22, 0.45, mats.blackAnodized, { pos: [0, -1.52, 8.2] }));
  put(g, box(2.15, 0.22, 0.45, mats.blackAnodized, { pos: [0, -1.52, 10.2] }));

  // --- Trigger guard + static trigger (no linkage, purely decorative) -----
  addTriggerGuard(g, mats.blackPolymer, 0.6, -3.4, -2.9, 0.95);
  addStaticTrigger(g, mats.polymerDark, -0.5);

  // --- Grip (angled back ~15°, rubber panels, medallion) -------------------
  const grip = new THREE.Group();
  grip.position.set(0, -0.3, -3.55);
  grip.rotation.set(0.26, 0, 0);
  g.add(grip);
  put(grip, rbox(2.7, 7.9, 3.4, mats.blackPolymer, 0.5, { pos: [0, -3.65, 0] }));
  put(grip, rbox(2.5, 7.4, 0.65, mats.polymerDark, 0.28, { pos: [0, -3.6, -1.78] })); // backstrap
  put(grip, rbox(2.5, 6.9, 0.6, mats.polymerDark, 0.28, { pos: [0, -3.4, 1.78] })); // front strap
  put(grip, rbox(0.34, 6.4, 2.7, mats.gripRubber, 0.15, { pos: [1.48, -3.75, 0] }));
  put(grip, rbox(0.34, 6.4, 2.7, mats.gripRubber, 0.15, { pos: [-1.48, -3.75, 0] }));
  for (let i = 0; i < 3; i++) {
    put(grip, box(2.3, 0.34, 0.18, mats.rubber, { pos: [0, -2.1 - i * 1.35, 2.06] })); // finger grooves
  }
  // Grip medallion on the right side: lathe-turned brass rim, steel face,
  // small pentagonal emblem prism + centre dot.
  put(grip, lathe([[0.02, -0.1], [0.68, -0.1], [0.88, 0], [0.68, 0.1], [0.02, 0.1]], mats.brass, { pos: [1.66, -3.7, 0.15], rot: [0, 0, -Math.PI / 2] }));
  put(grip, cyl(0.6, 0.6, 0.12, mats.gunmetal, { pos: [1.68, -3.7, 0.15], rot: [0, 0, -Math.PI / 2] }));
  put(grip, cyl(0.3, 0.3, 0.12, mats.gold, { pos: [1.74, -3.7, 0.15], rot: [0, 0, -Math.PI / 2], segments: 5 }));
  put(grip, sphere(0.13, mats.chrome, { pos: [1.8, -3.7, 0.15] }));
  sideScrew(grip, mats, 1.66, -1.9, 0, 1, 0.28);
  sideScrew(grip, mats, -1.66, -1.9, 0, -1, 0.28);
  // Magazine base plate (empty, decorative) + lanyard loop at the heel.
  put(grip, rbox(3.15, 0.75, 4.0, mats.blackAnodized, 0.2, { pos: [0, -7.8, 0.1] }));
  put(grip, box(1.1, 0.3, 0.25, mats.darkSteel, { pos: [0, -7.85, 2.05] }));
  put(grip, torus(0.55, 0.13, mats.steel, { pos: [0, -7.35, -2.15], rot: [0, Math.PI / 2, 0] }));

  // --- Under-barrel light/laser module (decorative, non-emitting) ----------
  // Mounted forward at z > +6, entirely clear of the cradle clamp zone.
  put(g, box(2.4, 1.15, 1.7, mats.darkSteel, { pos: [0, -1.75, 7.6] })); // clamp block on the rail
  sideBolt(g, mats, 1.22, -1.75, 7.6, 1);
  sideBolt(g, mats, -1.22, -1.75, 7.6, -1);
  put(g, rbox(2.6, 0.65, 4.6, mats.polymerDark, 0.2, { pos: [0, -2.05, 11.0] })); // saddle bridging to housing
  put(g, rbox(3.4, 2.5, 5.8, mats.blackAnodized, 0.38, { pos: [0, -3.25, 12.4] })); // housing y −2.0..−4.5, z 9.5..15.3
  for (const s of [1, -1] as const) {
    for (let i = 0; i < 3; i++) {
      put(g, box(0.12, 1.7, 0.28, mats.rubber, { pos: [s * 1.72, -3.2, 10.3 + i * 1.15] })); // ribbed side grip
    }
  }
  put(g, box(3.15, 2.25, 0.2, mats.darkSteel, { pos: [0, -3.25, 15.35] })); // front face plate
  // Large clear reflector lens (torus ring + glass + inner reflector).
  put(g, torus(0.8, 0.17, mats.chrome, { pos: [-0.78, -3.05, 15.48] }));
  put(g, cyl(0.68, 0.68, 0.14, mats.lensWhite, { pos: [-0.78, -3.05, 15.46], rot: [Math.PI / 2, 0, 0] }));
  put(g, cyl(0.42, 0.42, 0.1, mats.lensGlass, { pos: [-0.78, -3.05, 15.55], rot: [Math.PI / 2, 0, 0] }));
  // Small red laser aperture: decorative lens only — no emitter, no beam.
  put(g, torus(0.4, 0.13, mats.gunmetal, { pos: [0.88, -3.05, 15.48] }));
  put(g, cyl(0.32, 0.32, 0.12, mats.lensRed, { pos: [0.88, -3.05, 15.47], rot: [Math.PI / 2, 0, 0] }));
  // Mode toggle on the right flank, adjustment dial on top, rear dial.
  put(g, box(0.2, 0.5, 0.9, mats.polymerGray, { pos: [1.74, -2.55, 9.9], rot: [0.3, 0, 0] }));
  put(g, cyl(0.3, 0.3, 0.28, mats.darkSteel, { pos: [0.9, -1.92, 14.2] }));
  put(g, cyl(0.42, 0.42, 0.2, mats.polymerDark, { pos: [0, -3.2, 9.42], rot: [Math.PI / 2, 0, 0] }));
  sideScrew(g, mats, 1.72, -4.05, 14.6, 1, 0.26);
  sideScrew(g, mats, -1.72, -4.05, 14.6, -1, 0.26);

  // --- Decals ---------------------------------------------------------------
  decal(g, 'INERT PROP · NO FIRING MECHANISM', 5.6, 0.72, [1.47, 0.75, 5.2], 1, 84);
  decal(g, 'INERT PROP', 4.2, 0.62, [-1.47, 0.75, 5.2], -1, 110);
  decal(g, 'LIGHT/LASER · INERT', 3.4, 0.62, [1.73, -3.95, 12.4], 1, 92);
  decal(g, 'CAL .68 FOAM', 2.6, 0.5, [1.53, 2.95, 7.6], 1, 100);

  return g;
}

// ---------------------------------------------------------------------------
// 2) motorised — stock flywheel blaster rendered inert. Flywheels are static
//    discs, the battery tray is empty, no wiring, no projectiles.
// ---------------------------------------------------------------------------
function buildMotorised(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();
  g.name = 'motorised';

  // --- Main receiver + stock ------------------------------------------------
  put(g, rbox(5.2, 4.6, 30, mats.orangePolymer, 0.55, { pos: [0, 1.3, -2] })); // y −1.0..3.6, z −17..13
  put(g, rbox(4.6, 1.1, 27, mats.whitePolymer, 0.4, { pos: [0, 3.25, -3.5] })); // top cover spine, top 3.8
  put(g, box(3.6, 0.4, 7.5, mats.polymerDark, { pos: [0, -1.0, 0.5] })); // clamp skid pad, bottom y −1.2 (z −3.25..4.25)
  put(g, rbox(0.28, 2.1, 13, mats.bluePolymer, 0.12, { pos: [2.62, 1.7, -8] })); // side accent panels
  put(g, rbox(0.28, 2.1, 13, mats.bluePolymer, 0.12, { pos: [-2.62, 1.7, -8] }));
  put(g, box(0.16, 0.5, 26, mats.polymerDark, { pos: [2.6, 0.2, -3] })); // shell seam lines
  put(g, box(0.16, 0.5, 26, mats.polymerDark, { pos: [-2.6, 0.2, -3] }));
  // Rear stock with shoulder pad, cheek riser and adjustment rails.
  put(g, rbox(4.8, 3.8, 12.5, mats.whitePolymer, 0.5, { pos: [0, 0.8, -22] })); // z −28.25..−15.75
  put(g, rbox(5.1, 4.4, 1.3, mats.rubber, 0.4, { pos: [0, 0.85, -28.1] })); // shoulder pad
  put(g, rbox(4.2, 0.8, 7.5, mats.polymerGray, 0.3, { pos: [0, 2.95, -22.5] })); // cheek riser
  put(g, box(0.3, 0.7, 10, mats.polymerDark, { pos: [2.45, -0.4, -21] }));
  put(g, box(0.3, 0.7, 10, mats.polymerDark, { pos: [-2.45, -0.4, -21] }));
  put(g, box(1.6, 0.5, 0.9, mats.orangePolymer, { pos: [0, -1.15, -17.5] })); // stock release button
  // Static top slider / charging handle loop at the rear of the receiver.
  put(g, rbox(2.6, 0.7, 4.5, mats.polymerGray, 0.25, { pos: [0, 3.95, -14.5] }));

  // --- Top rail pedestal + rail (camera foot, top at y 4.3) ------------------
  put(g, rbox(3.4, 0.9, 5.8, mats.polymerDark, 0.25, { pos: [0, 3.6, 4.15] }));
  addTopRail(g, mats);
  // Small fixed sights, well clear of the rail zone (z 2..7).
  put(g, box(1.7, 0.3, 0.8, mats.polymerDark, { pos: [0, 3.9, -10.5] }));
  put(g, box(0.3, 0.75, 0.3, mats.polymerDark, { pos: [0, 4.4, -10.5] })); // rear sight post, top ≈4.8
  put(g, box(1.5, 0.3, 0.8, mats.polymerDark, { pos: [0, 3.95, 12.2] }));
  put(g, box(0.28, 0.7, 0.3, mats.polymerDark, { pos: [0, 4.4, 12.2] })); // front sight post

  // --- Flywheel cage (front) --------------------------------------------------
  put(g, rbox(6.5, 5.2, 9.5, mats.polymerGray, 0.6, { pos: [0, 1.2, 17.5] })); // y −1.4..3.8, z 12.75..22.25
  put(g, rbox(0.35, 3.9, 7.5, mats.orangePolymer, 0.15, { pos: [3.24, 1.3, 17.5] }));
  put(g, rbox(0.35, 3.9, 7.5, mats.orangePolymer, 0.15, { pos: [-3.24, 1.3, 17.5] }));
  // Flywheel openings: dark recess + static unpowered flywheel disc + hub + spokes.
  for (const s of [1, -1] as const) {
    const rotX: Vec3 = s > 0 ? [0, 0, -Math.PI / 2] : [0, 0, Math.PI / 2];
    put(g, cyl(1.75, 1.75, 0.3, mats.rubber, { pos: [s * 3.3, 1.35, 17.5], rot: rotX }));
    put(g, cyl(1.38, 1.38, 0.26, mats.polymerDark, { pos: [s * 3.38, 1.35, 17.5], rot: rotX }));
    for (let i = 0; i < 3; i++) {
      put(g, box(0.14, 2.3, 0.5, mats.polymerGray, { pos: [s * 3.54, 1.35, 17.5], rot: [(i * Math.PI) / 3, 0, 0] }));
    }
    put(g, cyl(0.48, 0.48, 0.3, mats.darkSteel, { pos: [s * 3.56, 1.35, 17.5], rot: rotX }));
  }
  // Cage cycle/jam door on top + cooling vents.
  put(g, rbox(2.8, 0.45, 4.2, mats.orangePolymer, 0.18, { pos: [0, 3.9, 16.5] }));
  for (let i = 0; i < 3; i++) {
    put(g, box(3.0, 0.16, 0.5, mats.rubber, { pos: [0, 3.82, 20 + i * 0.85] }));
  }
  // Barrel + orange muzzle tip with sealed bore.
  put(g, cyl(1.18, 1.25, 2.2, mats.polymerGray, { pos: [0, 1.55, 22.6], rot: [Math.PI / 2, 0, 0] }));
  addBoreZ(g, mats, 0, 1.55, 25.6, 4.4, 1.08, mats.orangePolymer); // muzzle face at z ≈27.8
  put(g, torus(1.14, 0.16, mats.polymerDark, { pos: [0, 1.55, 24] }));
  put(g, torus(1.14, 0.16, mats.polymerDark, { pos: [0, 1.55, 26] }));

  // --- Grip, trigger guard, locked static trigger -----------------------------
  addTriggerGuard(g, mats.orangePolymer, -0.4, -4.6, -2.5, 1.5);
  addStaticTrigger(g, mats.polymerDark, -1.4, 0.32);
  const grip = new THREE.Group();
  grip.position.set(0, -0.6, -5.6);
  grip.rotation.set(0.22, 0, 0);
  g.add(grip);
  put(grip, rbox(4.3, 8.2, 3.3, mats.polymerDark, 0.55, { pos: [0, -3.9, 0] })); // bottom ≈ y −8.6 world
  put(grip, rbox(0.32, 6.6, 2.7, mats.gripRubber, 0.15, { pos: [2.2, -4.1, 0] }));
  put(grip, rbox(0.32, 6.6, 2.7, mats.gripRubber, 0.15, { pos: [-2.2, -4.1, 0] }));
  put(grip, rbox(4.5, 0.75, 3.5, mats.blackAnodized, 0.25, { pos: [0, -8.05, 0] })); // grip base cap
  // Selector switch + rev-trigger blank on the receiver above the grip.
  put(g, cyl(0.5, 0.5, 0.25, mats.polymerGray, { pos: [2.62, 1.9, -3.6], rot: [0, 0, -Math.PI / 2] }));
  put(g, box(0.2, 0.35, 1.3, mats.polymerGray, { pos: [2.75, 2.25, -3.9], rot: [0.5, 0, 0] }));
  put(g, rbox(0.25, 0.7, 1.8, mats.bluePolymer, 0.1, { pos: [2.66, 0.6, -4.4] }));

  // --- Empty banana magazine (forward of the clamp zone, no darts) -----------
  put(g, box(4.3, 2.3, 4.6, mats.polymerDark, { pos: [0, -1.85, 9.6] })); // mag well
  put(g, rbox(3.7, 3.0, 3.9, mats.bluePolymer, 0.35, { pos: [0, -3.8, 9.6] }));
  put(g, rbox(3.55, 2.7, 3.6, mats.bluePolymer, 0.35, { pos: [0, -5.9, 10.4], rot: [-0.28, 0, 0] }));
  put(g, rbox(3.4, 2.6, 3.4, mats.bluePolymer, 0.35, { pos: [0, -7.1, 11.5], rot: [-0.48, 0, 0] }));
  put(g, box(3.6, 0.4, 3.5, mats.orangePolymer, { pos: [0, -8.45, 12.2], rot: [-0.48, 0, 0] })); // base plate
  put(g, box(0.14, 1.8, 0.6, mats.rubber, { pos: [1.86, -4.2, 9.9] })); // empty-level window slot
  put(g, box(0.14, 1.8, 0.6, mats.rubber, { pos: [-1.86, -4.2, 9.9] }));

  // --- Battery tray door (empty, contacts removed) ------------------------------
  put(g, rbox(0.28, 2.7, 7.5, mats.whitePolymer, 0.12, { pos: [2.62, 0.9, -12.5] }));
  put(g, box(0.22, 0.6, 1.4, mats.orangePolymer, { pos: [2.8, 0.9, -9.4] })); // latch
  put(g, rbox(0.24, 2.4, 6.5, mats.polymerGray, 0.12, { pos: [-2.62, 0.9, -12.5] }));

  // --- Vents, screws, sling loops ----------------------------------------------
  for (let i = 0; i < 4; i++) {
    put(g, box(0.14, 0.3, 1.6, mats.rubber, { pos: [2.62, 2.6, 6.5 + i * 0.75] }));
  }
  sideScrew(g, mats, 2.62, 2.7, -14, 1);
  sideScrew(g, mats, 2.62, -0.2, -2, 1);
  sideScrew(g, mats, 2.62, 2.7, 10, 1);
  sideScrew(g, mats, -2.62, 2.7, -14, -1);
  sideScrew(g, mats, -2.62, -0.2, -2, -1);
  sideBolt(g, mats, 3.42, 2.9, 14.8, 1, 0.3);
  sideBolt(g, mats, 3.42, -0.2, 20.2, 1, 0.3);
  sideBolt(g, mats, -3.42, 2.9, 14.8, -1, 0.3);
  put(g, torus(0.85, 0.16, mats.darkSteel, { pos: [2.5, 2.2, -26.5], rot: [0, Math.PI / 2, 0] })); // rear sling loop
  put(g, torus(0.85, 0.16, mats.darkSteel, { pos: [-3.3, 2.9, 20.5], rot: [0, Math.PI / 2, 0] })); // front sling loop

  // --- Decals --------------------------------------------------------------------
  decal(g, 'MOTORISED · INERT PROP', 8.4, 1.1, [2.64, 1.85, -7.5], 1, 96);
  decal(g, 'NO PROJECTILES', 5.4, 0.85, [-2.64, 1.85, -7.5], -1, 100);
  decal(g, 'BATTERY TRAY · EMPTY', 5.2, 0.8, [2.78, 0.9, -12.5], 1, 92);
  decal(g, '12 DART', 2.8, 0.7, [1.88, -6.0, 10.8], 1, 104);

  return g;
}

// ---------------------------------------------------------------------------
// 3) spring — stock spring-pump blaster rendered inert. Pump slide is locked,
//    the side window shows a decorative static spring behind glass with the
//    air path sealed; magazine and breech are empty.
// ---------------------------------------------------------------------------
function buildSpring(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();
  g.name = 'spring';

  // --- Main body + rear stock ---------------------------------------------------
  put(g, rbox(5.0, 4.4, 22, mats.tealPolymer, 0.55, { pos: [0, 1.2, -1] })); // y −1.0..3.4, z −12..10
  put(g, rbox(4.4, 0.95, 20, mats.whitePolymer, 0.4, { pos: [0, 3.25, -1] })); // top cover, top ≈3.7
  put(g, box(3.6, 0.4, 7.5, mats.polymerDark, { pos: [0, -1.0, 0.5] })); // clamp skid pad, bottom y −1.2
  put(g, rbox(0.28, 2.0, 11, mats.orangePolymer, 0.12, { pos: [2.52, 1.6, -7] })); // side accent panels
  put(g, rbox(0.28, 2.0, 11, mats.orangePolymer, 0.12, { pos: [-2.52, 1.6, -7] }));
  put(g, rbox(4.6, 3.6, 11, mats.whitePolymer, 0.5, { pos: [0, 0.9, -16.5] })); // rear stock, z −22..−11
  put(g, rbox(5.0, 4.2, 1.2, mats.rubber, 0.4, { pos: [0, 0.95, -21.8] })); // butt pad
  put(g, box(4.0, 0.35, 6.0, mats.polymerGray, { pos: [0, -1.0, -17] })); // stock skid plate
  put(g, rbox(3.9, 0.7, 6.0, mats.tealPolymer, 0.3, { pos: [0, 2.85, -17] })); // cheek pad

  // --- Top rail pedestal + rail (camera foot, top at y 4.3) -----------------------
  put(g, rbox(3.4, 0.9, 5.8, mats.polymerDark, 0.25, { pos: [0, 3.55, 4.15] }));
  addTopRail(g, mats);
  put(g, box(1.6, 0.28, 0.8, mats.polymerDark, { pos: [0, 3.85, -9.5] }));
  put(g, box(0.3, 0.7, 0.3, mats.polymerDark, { pos: [0, 4.3, -9.5] })); // rear sight post, top ≈4.65
  put(g, box(1.4, 0.28, 0.8, mats.polymerDark, { pos: [0, 3.8, 11.5] }));
  put(g, box(0.28, 0.65, 0.3, mats.polymerDark, { pos: [0, 4.25, 11.5] })); // front sight post

  // --- Decorative plunger window (right side): dark recess, static spring coils
  //     and guide rod behind a glass cover. Air path is sealed — display only.
  put(g, box(0.28, 1.9, 8.4, mats.rubber, { pos: [2.58, 1.55, -2] }));
  put(g, cyl(0.2, 0.2, 7.6, mats.steel, { pos: [2.55, 1.55, -2], rot: [Math.PI / 2, 0, 0] }));
  for (let i = 0; i < 6; i++) {
    // Coils flattened in X so they sit behind the raised glass cover.
    const coil = put(g, torus(0.58, 0.11, mats.darkSteel, { pos: [2.55, 1.55, -5.3 + i * 1.32] }));
    coil.scale.x = 0.35;
  }
  const seatA = put(g, cyl(0.78, 0.78, 0.3, mats.polymerDark, { pos: [2.55, 1.55, -6.1], rot: [Math.PI / 2, 0, 0] }));
  seatA.scale.x = 0.3;
  const seatB = put(g, cyl(0.78, 0.78, 0.3, mats.polymerDark, { pos: [2.55, 1.55, 2.1], rot: [Math.PI / 2, 0, 0] }));
  seatB.scale.x = 0.3;
  put(g, box(0.1, 2.05, 8.6, mats.glass, { pos: [2.85, 1.55, -2] })); // glass cover
  put(g, box(0.16, 0.3, 8.8, mats.polymerDark, { pos: [2.8, 2.62, -2] })); // window frame rails
  put(g, box(0.16, 0.3, 8.8, mats.polymerDark, { pos: [2.8, 0.48, -2] }));

  // --- Barrel, orange muzzle tip, pump handle (locked static) ----------------------
  put(g, cyl(1.0, 1.08, 5.5, mats.tealPolymer, { pos: [0, 1.7, 13.5], rot: [Math.PI / 2, 0, 0] })); // barrel shroud root
  addBoreZ(g, mats, 0, 1.7, 20.5, 9, 0.92, mats.polymerGray); // barrel to z 25
  put(g, cyl(1.06, 1.06, 2.6, mats.safetyOrange, { pos: [0, 1.7, 24.7], rot: [Math.PI / 2, 0, 0] })); // orange tip to z 26
  put(g, cyl(0.55, 0.55, 0.2, mats.rubber, { pos: [0, 1.7, 26.0], rot: [Math.PI / 2, 0, 0] })); // sealed bore face
  // Pump handle under the barrel: grip block with ring ridges, locked in place.
  put(g, rbox(4.6, 2.1, 7.2, mats.orangePolymer, 0.45, { pos: [0, -0.35, 14.8] })); // z 11.2..18.4
  for (let i = 0; i < 5; i++) {
    put(g, box(4.75, 1.75, 0.38, mats.polymerDark, { pos: [0, -0.35, 12.3 + i * 1.25] }));
  }
  put(g, box(0.5, 0.5, 6.5, mats.darkSteel, { pos: [2.2, 0.75, 13.5] })); // pump slide rails
  put(g, box(0.5, 0.5, 6.5, mats.darkSteel, { pos: [-2.2, 0.75, 13.5] }));
  put(g, rbox(2.6, 0.4, 3.2, mats.whitePolymer, 0.15, { pos: [0, 2.85, 15.5] })); // breech/jam door (empty)

  // --- Grip, trigger guard, locked static trigger ----------------------------------
  addTriggerGuard(g, mats.tealPolymer, -0.6, -4.4, -2.5, 1.5);
  addStaticTrigger(g, mats.polymerDark, -1.5, 0.32);
  const grip = new THREE.Group();
  grip.position.set(0, -0.6, -5.2);
  grip.rotation.set(0.22, 0, 0);
  g.add(grip);
  put(grip, rbox(4.2, 7.8, 3.2, mats.polymerDark, 0.55, { pos: [0, -3.7, 0] })); // bottom ≈ y −8.4 world
  put(grip, rbox(0.32, 5.9, 2.6, mats.gripRubber, 0.15, { pos: [2.15, -3.9, 0] }));
  put(grip, rbox(0.32, 5.9, 2.6, mats.gripRubber, 0.15, { pos: [-2.15, -3.9, 0] }));
  put(grip, rbox(4.4, 0.75, 3.5, mats.blackAnodized, 0.25, { pos: [0, -7.65, 0] })); // grip base cap
  // Safety selector + trigger lock tab (both moulded static).
  put(g, cyl(0.46, 0.46, 0.25, mats.orangePolymer, { pos: [2.52, 1.9, -3.4], rot: [0, 0, -Math.PI / 2] }));
  put(g, box(0.2, 0.32, 1.1, mats.polymerGray, { pos: [2.62, 2.15, -3.7], rot: [0.5, 0, 0] }));

  // --- Empty magazine (forward of the clamp zone, no darts) -------------------------
  put(g, box(4.1, 2.0, 3.6, mats.polymerDark, { pos: [0, -1.7, 8.6] })); // mag well
  put(g, rbox(3.5, 3.2, 3.3, mats.tealPolymer, 0.35, { pos: [0, -3.9, 8.6] }));
  put(g, rbox(3.35, 2.8, 3.15, mats.tealPolymer, 0.35, { pos: [0, -6.2, 9.3], rot: [-0.25, 0, 0] }));
  put(g, box(3.55, 0.5, 3.4, mats.orangePolymer, { pos: [0, -7.75, 9.9], rot: [-0.25, 0, 0] })); // base plate
  put(g, box(0.14, 1.6, 0.55, mats.rubber, { pos: [1.77, -4.0, 8.8] })); // empty-level window slot
  put(g, box(0.14, 1.6, 0.55, mats.rubber, { pos: [-1.77, -4.0, 8.8] }));

  // --- Vents, screws, sling loop ------------------------------------------------------
  for (let i = 0; i < 4; i++) {
    put(g, box(0.14, 0.3, 1.4, mats.rubber, { pos: [-2.52, 2.5, 5.5 + i * 0.72] }));
  }
  sideScrew(g, mats, 2.52, 2.7, -9, 1);
  sideScrew(g, mats, 2.52, -0.3, 6, 1);
  sideScrew(g, mats, 2.52, 2.7, -1, 1, 0.26);
  sideScrew(g, mats, -2.52, 2.7, -9, -1);
  sideScrew(g, mats, -2.52, -0.3, 6, -1);
  sideBolt(g, mats, 2.52, -0.5, -11.5, 1, 0.3);
  sideBolt(g, mats, -2.52, -0.5, -11.5, -1, 0.3);
  put(g, torus(0.8, 0.15, mats.darkSteel, { pos: [2.35, 2.0, -20.5], rot: [0, Math.PI / 2, 0] })); // rear sling loop
  put(g, torus(0.7, 0.14, mats.darkSteel, { pos: [-2.5, 0.6, 10.5], rot: [0, Math.PI / 2, 0] })); // front sling loop

  // --- Decals ----------------------------------------------------------------------------
  decal(g, 'SPRING · INERT PROP', 7.6, 1.05, [-2.54, 1.6, -7], -1, 96);
  decal(g, 'NO PROJECTILES', 5.2, 0.85, [2.54, -0.35, -8.5], 1, 100);
  decal(g, 'DISPLAY SPRING · SEALED', 4.6, 0.7, [2.54, -0.35, -1.8], 1, 84);
  decal(g, '6 DART', 2.4, 0.65, [1.79, -5.8, 9.4], 1, 108);

  return g;
}

/**
 * Build an inert blaster prop. Unknown ids fall back to 'pistolProp'.
 * The returned group is tagged 'blaster' with identity rotation; the scene
 * positions it at the tilt-local blaster mount point.
 */
export function buildBlaster(blasterId: string, mats: MaterialLib): THREE.Group {
  setDefaultScrewMaterial(mats.darkSteel);
  let root: THREE.Group;
  switch (blasterId) {
    case 'motorised':
      root = buildMotorised(mats);
      break;
    case 'spring':
      root = buildSpring(mats);
      break;
    case 'pistolProp':
    default:
      root = buildPistol(mats);
      break;
  }
  return tag(root, 'blaster');
}
