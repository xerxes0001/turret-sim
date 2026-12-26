import * as THREE from 'three';
import type { MaterialLib } from '../materials';
import {
  addScrew,
  box,
  cyl,
  extrude,
  labelPlane,
  rbox,
  sphere,
  tag,
  torus,
  tube,
} from './helpers';
import type { Vec3 } from './helpers';

const ROTZ = [Math.PI / 2, 0, 0] as Vec3; // cylinder axis along +Z
const ROTX = [0, 0, Math.PI / 2] as Vec3; // cylinder axis along +X

/**
 * Shared camera mast: rail-clamp foot (bottom at local y = -4.6, z = -1.5),
 * ball/tilt joint and vertical post. `topY` is the underside of the camera base plate.
 * Foot plate spans x ±1.6, z -3.0..0.0; jaws + thumbscrew on the right (+X) side.
 */
function buildMount(mats: MaterialLib, topY: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'camera-mount';

  // ----- clamp foot -----
  g.add(rbox(3.2, 0.34, 3.0, mats.darkSteel, 0.1, { pos: [0, -4.43, -1.5] })); // y -4.60..-4.26
  g.add(rbox(1.5, 0.4, 1.5, mats.darkSteel, 0.1, { pos: [0, -4.06, -1.5] })); // post socket, top -3.86
  g.add(rbox(0.46, 0.74, 2.3, mats.gunmetal, 0.08, { pos: [-1.32, -3.9, -1.5] }));
  g.add(rbox(0.46, 0.74, 2.3, mats.gunmetal, 0.08, { pos: [1.32, -3.9, -1.5] }));
  g.add(box(0.06, 0.46, 1.9, mats.rubber, { pos: [-1.075, -3.88, -1.5] }));
  g.add(box(0.06, 0.46, 1.9, mats.rubber, { pos: [1.075, -3.88, -1.5] }));
  addScrew(g, -1.32, -3.53, -2.35, { axis: '-y', size: 0.16, headMat: mats.steel, shaftMat: mats.steel });
  addScrew(g, -1.32, -3.53, -0.65, { axis: '-y', size: 0.16, headMat: mats.steel, shaftMat: mats.steel });
  // knurled thumbscrew on the right side (+X)
  g.add(cyl(0.2, 0.2, 0.22, mats.steel, { pos: [1.66, -3.88, -1.5], rot: ROTX, segments: 18 }));
  g.add(cyl(0.12, 0.12, 0.86, mats.steel, { pos: [2.08, -3.88, -1.5], rot: ROTX, segments: 14 }));
  g.add(cyl(0.38, 0.38, 0.4, mats.blackAnodized, { pos: [2.6, -3.88, -1.5], rot: ROTX, segments: 20 }));
  g.add(torus(0.385, 0.035, mats.steel, { pos: [2.5, -3.88, -1.5], rot: [0, Math.PI / 2, 0], radialSegments: 8, tubularSegments: 20 }));
  g.add(torus(0.385, 0.035, mats.steel, { pos: [2.7, -3.88, -1.5], rot: [0, Math.PI / 2, 0], radialSegments: 8, tubularSegments: 20 }));
  g.add(cyl(0.13, 0.13, 0.06, mats.steel, { pos: [2.83, -3.88, -1.5], rot: ROTX, segments: 12 }));

  // ----- post, ball joint and gusset -----
  const ballY = topY - 0.55;
  const postBottom = -3.88;
  const postTop = ballY - 0.24;
  const postH = postTop - postBottom;
  g.add(rbox(0.8, postH, 0.8, mats.brushedAlu, 0.06, { pos: [0, (postTop + postBottom) / 2, -1.5] }));
  g.add(rbox(0.98, 0.16, 0.98, mats.darkSteel, 0.05, { pos: [0, postBottom + 0.08, -1.5] }));
  g.add(rbox(0.98, 0.16, 0.98, mats.darkSteel, 0.05, { pos: [0, postTop - 0.04, -1.5] }));
  // triangular gusset from foot front up the post
  const gTop = Math.min(topY - 0.95, -3.15);
  const tri = new THREE.Shape();
  tri.moveTo(1.1, gTop);
  tri.lineTo(0.18, -4.26);
  tri.lineTo(1.1, -4.26);
  tri.closePath();
  g.add(extrude(tri, 0.16, mats.darkSteel, { rot: [0, Math.PI / 2, 0], bevel: 0.025 }));
  // ball + neck
  g.add(cyl(0.32, 0.38, 0.24, mats.darkSteel, { pos: [0, ballY - 0.36, -1.5], segments: 18 }));
  g.add(sphere(0.44, mats.steel, { pos: [0, ballY, -1.5], widthSegments: 26, heightSegments: 18 }));
  // clevis bolted to the base plate underside
  g.add(rbox(2.0, 0.18, 1.25, mats.darkSteel, 0.06, { pos: [0, topY - 0.09, -1.5] }));
  g.add(rbox(0.18, 0.8, 1.0, mats.darkSteel, 0.06, { pos: [0.66, ballY, -1.5] }));
  g.add(rbox(0.18, 0.8, 1.0, mats.darkSteel, 0.06, { pos: [-0.66, ballY, -1.5] }));
  addScrew(g, 0.75, ballY, -1.5, { axis: '-x', size: 0.22, headMat: mats.steel, shaftMat: mats.steel });
  addScrew(g, -0.75, ballY, -1.5, { axis: '+x', size: 0.22, headMat: mats.steel, shaftMat: mats.steel });
  return g;
}

/** Knurled rubber grip ring around a Z-axis lens barrel. */
function addKnurlRing(parent: THREE.Object3D, mats: MaterialLib, z: number, width: number, ribs: number): void {
  parent.add(cyl(1.5, 1.5, width, mats.rubber, { pos: [0, 0, z], rot: ROTZ, segments: 28 }));
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    parent.add(
      box(0.16, 0.3, width * 0.94, mats.rubber, {
        pos: [Math.cos(a) * 1.51, Math.sin(a) * 1.51, z],
        rot: [0, 0, a],
      }),
    );
  }
}

function buildZoomCamera(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();
  g.name = 'camera-zoom1080';
  const topY = -2.42;

  // ---------- mounting base plate under body (y -2.42..-2.02) ----------
  g.add(rbox(3.4, 0.4, 3.0, mats.darkSteel, 0.1, { pos: [0, -2.22, -0.3] }));
  g.add(rbox(3.0, 0.14, 2.6, mats.brushedAlu, 0.05, { pos: [0, -2.04, -0.3] }));
  g.add(buildMount(mats, topY));

  // ---------- anodized box body 4.4 x 4.0 x 5.4 (z -2.7..2.7) ----------
  g.add(rbox(4.4, 4.0, 5.4, mats.gunmetal, 0.24));
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      g.add(rbox(0.42, 0.42, 5.0, mats.blackAnodized, 0.06, { pos: [sx * 1.98, sy * 1.79, -0.05], rot: [0, 0, Math.PI / 4] }));
    }
  }
  // lighter machined top panel
  g.add(rbox(3.5, 0.12, 4.4, mats.brushedAlu, 0.05, { pos: [0, 2.02, -0.15] }));
  g.add(
    labelPlane('CAM-01', {
      width: 1.8,
      height: 0.42,
      fontSize: 74,
      weight: 800,
      color: '#eef3f7',
      bg: '#14171b',
      border: '#5c6a78',
      pos: [0, 2.095, -1.3],
      rot: [-Math.PI / 2, 0, 0],
      texWidth: 512,
    }),
  );
  // 1/4"-20 brass tripod boss
  g.add(cyl(0.34, 0.36, 0.16, mats.brass, { pos: [-1.25, 2.14, 1.25], segments: 22 }));
  g.add(cyl(0.15, 0.15, 0.05, mats.pcbBlack, { pos: [-1.25, 2.225, 1.25], segments: 14 }));
  // two tiny top-plate screws
  addScrew(g, 1.5, 2.08, 1.75, { axis: '-y', size: 0.15, headMat: mats.steel, shaftMat: mats.steel });
  addScrew(g, -1.5, 2.08, 1.75, { axis: '-y', size: 0.15, headMat: mats.steel, shaftMat: mats.steel });

  // ---------- front plate + lens assembly ----------
  g.add(rbox(3.9, 3.3, 0.14, mats.blackAnodized, 0.12, { pos: [0, 0, 2.69] }));
  // status LED, front upper-right
  g.add(cyl(0.16, 0.16, 0.06, mats.pcbBlack, { pos: [1.58, 1.42, 2.77], rot: ROTZ, segments: 16 }));
  g.add(cyl(0.09, 0.09, 0.08, mats.ledGreen, { pos: [1.58, 1.42, 2.79], rot: ROTZ, segments: 14 }));

  // stepped base ring (r 1.65, z 2.70..3.10)
  g.add(cyl(1.65, 1.78, 0.4, mats.blackAnodized, { pos: [0, 0, 2.9], rot: ROTZ, segments: 40 }));
  g.add(torus(1.68, 0.075, mats.brushedAlu, { pos: [0, 0, 3.08], radialSegments: 10, tubularSegments: 40 }));
  // long zoom barrel (r 1.45, z 3.10..5.80)
  g.add(cyl(1.45, 1.5, 2.7, mats.blackAnodized, { pos: [0, 0, 4.45], rot: ROTZ, segments: 40 }));
  g.add(cyl(1.49, 1.49, 0.08, mats.brushedAlu, { pos: [0, 0, 3.72], rot: ROTZ, segments: 40 }));
  // knurled rubber zoom / focus rings
  addKnurlRing(g, mats, 4.18, 0.52, 10);
  addKnurlRing(g, mats, 5.22, 0.46, 10);
  // front hood ring (r 1.7, z 5.80..6.50) with inner black baffle
  g.add(cyl(1.7, 1.67, 0.7, mats.blackAnodized, { pos: [0, 0, 6.15], rot: ROTZ, segments: 44, open: true }));
  g.add(torus(1.585, 0.1, mats.blackAnodized, { pos: [0, 0, 5.82], radialSegments: 10, tubularSegments: 44 }));
  g.add(torus(1.62, 0.085, mats.blackAnodized, { pos: [0, 0, 6.5], radialSegments: 10, tubularSegments: 44 }));
  g.add(torus(1.32, 0.17, mats.pcbBlack, { pos: [0, 0, 6.38], radialSegments: 12, tubularSegments: 40 }));
  // recessed front glass + coated element + iris + aperture + glint
  g.add(cyl(1.15, 1.15, 0.08, mats.lensGlass, { pos: [0, 0, 6.42], rot: ROTZ, segments: 40 }));
  g.add(cyl(0.86, 0.86, 0.05, mats.lensCoated, { pos: [0, 0, 6.485], rot: ROTZ, segments: 36 }));
  g.add(torus(0.72, 0.085, mats.blackAnodized, { pos: [0, 0, 6.5], radialSegments: 10, tubularSegments: 36 }));
  g.add(cyl(0.62, 0.62, 0.04, mats.lensIR, { pos: [0, 0, 6.5], rot: ROTZ, segments: 32 }));
  g.add(torus(0.38, 0.03, mats.lensCoated, { pos: [0, 0, 6.54], rot: [0, 0, 1.8], arc: 1.25, radialSegments: 8, tubularSegments: 24 }));

  // ---------- side (+X) label plate ----------
  g.add(rbox(0.1, 1.75, 3.5, mats.pcbBlack, 0.08, { pos: [2.22, -0.2, 0.15] }));
  g.add(box(0.05, 0.1, 3.4, mats.blueMetal, { pos: [2.285, 0.56, 0.15] }));
  g.add(
    labelPlane('1080p ZOOM CAM', {
      width: 3.2,
      height: 0.5,
      fontSize: 78,
      weight: 800,
      color: '#f4f7fa',
      pos: [2.29, 0.15, 0.15],
      rot: [0, Math.PI / 2, 0],
      texWidth: 768,
    }),
  );
  g.add(
    labelPlane('5–50 mm · UVC 30fps', {
      width: 3.2,
      height: 0.32,
      fontSize: 46,
      weight: 600,
      color: '#9fb4c8',
      pos: [2.29, -0.33, 0.15],
      rot: [0, Math.PI / 2, 0],
      texWidth: 768,
    }),
  );

  // ---------- rear USB-C port + strain relief + cable pigtail ----------
  g.add(rbox(1.0, 0.36, 0.14, mats.chrome, 0.14, { pos: [0, 0.55, -2.72] }));
  g.add(rbox(0.8, 0.2, 0.1, mats.pcbBlack, 0.08, { pos: [0, 0.55, -2.79] }));
  g.add(rbox(0.62, 0.46, 0.62, mats.rubber, 0.12, { pos: [0, 0.55, -3.06] }));
  g.add(
    tube(
      [
        [0, 0.55, -3.34],
        [0, 0.52, -4.3],
        [0.12, 0.15, -5.4],
        [0.45, -0.5, -6.6],
        [0.95, -1.15, -7.4],
      ],
      0.16,
      mats.wireBlack,
      { tubularSegments: 34, radialSegments: 10 },
    ),
  );

  return g;
}

function buildWebcam(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();
  g.name = 'camera-webcam';
  const topY = -1.68;

  // ---------- wide bar body 8.2 x 2.7 x 3.2 ----------
  g.add(rbox(8.2, 2.7, 3.2, mats.blackPolymer, 0.55));
  // glossy front glass strip (lensGlass + glass cover), z ~1.4..1.7
  g.add(rbox(7.4, 2.1, 0.2, mats.lensGlass, 0.1, { pos: [0, 0, 1.52] }));
  g.add(rbox(7.2, 1.9, 0.06, mats.glass, 0.08, { pos: [0, 0, 1.68] }));
  // central lens ring, sitting slightly proud of the glass
  g.add(cyl(0.66, 0.7, 0.3, mats.chrome, { pos: [0, 0, 1.74], rot: ROTZ, segments: 32 }));
  g.add(cyl(0.52, 0.56, 0.1, mats.blackAnodized, { pos: [0, 0, 1.9], rot: ROTZ, segments: 28 }));
  g.add(cyl(0.46, 0.46, 0.05, mats.lensGlass, { pos: [0, 0, 1.94], rot: ROTZ, segments: 28 }));
  g.add(cyl(0.3, 0.3, 0.03, mats.lensCoated, { pos: [0, 0, 1.975], rot: ROTZ, segments: 24 }));
  g.add(torus(0.2, 0.02, mats.lensWhite, { pos: [0, 0, 2.005], rot: [0, 0, 2.2], arc: 1.2, radialSegments: 6, tubularSegments: 18 }));
  // status LED + microphone dots
  g.add(cyl(0.09, 0.09, 0.05, mats.pcbBlack, { pos: [0.95, 0.42, 1.735], rot: ROTZ, segments: 14 }));
  g.add(cyl(0.055, 0.055, 0.05, mats.ledGreen, { pos: [0.95, 0.42, 1.755], rot: ROTZ, segments: 12 }));
  g.add(cyl(0.06, 0.06, 0.04, mats.pcbBlack, { pos: [1.08, -0.28, 1.735], rot: ROTZ, segments: 12 }));
  g.add(cyl(0.06, 0.06, 0.04, mats.pcbBlack, { pos: [-1.08, -0.28, 1.735], rot: ROTZ, segments: 12 }));

  // ---------- top privacy shutter slider + label ----------
  g.add(rbox(2.6, 0.12, 0.6, mats.polymerDark, 0.05, { pos: [-1.55, 1.37, -0.35] }));
  g.add(rbox(0.72, 0.22, 0.52, mats.brushedAlu, 0.08, { pos: [-2.2, 1.49, -0.35] }));
  g.add(box(0.06, 0.03, 0.38, mats.pcbBlack, { pos: [-2.32, 1.605, -0.35] }));
  g.add(box(0.06, 0.03, 0.38, mats.pcbBlack, { pos: [-2.08, 1.605, -0.35] }));
  g.add(
    labelPlane('1080p WEBCAM', {
      width: 3.1,
      height: 0.56,
      fontSize: 82,
      weight: 800,
      color: '#e8edf2',
      pos: [1.55, 1.357, 0.3],
      rot: [-Math.PI / 2, 0, 0],
      texWidth: 768,
    }),
  );
  g.add(
    labelPlane('FULL HD · 78°', {
      width: 1.9,
      height: 0.26,
      fontSize: 44,
      weight: 600,
      color: '#8fa0b0',
      pos: [1.55, 1.357, 0.82],
      rot: [-Math.PI / 2, 0, 0],
      texWidth: 512,
    }),
  );

  // ---------- rear cable strain relief + short USB pigtail ----------
  g.add(rbox(0.62, 0.42, 0.64, mats.rubber, 0.12, { pos: [1.9, -0.4, -1.82] }));
  g.add(
    tube(
      [
        [1.9, -0.4, -2.12],
        [1.9, -0.5, -3.2],
        [1.78, -0.9, -4.2],
        [1.55, -1.35, -5.0],
      ],
      0.15,
      mats.wireBlack,
      { tubularSegments: 28, radialSegments: 10 },
    ),
  );
  g.add(sphere(0.15, mats.wireBlack, { pos: [1.55, -1.35, -5.0], widthSegments: 12, heightSegments: 8 }));

  // ---------- cradle clip + base plate (y -1.68..-1.36) + shared mast ----------
  g.add(rbox(8.0, 0.32, 3.9, mats.darkSteel, 0.08, { pos: [0, -1.52, -0.15] }));
  for (const sx of [-1, 1]) {
    // corner clips gripping the rounded ends of the bar, clear of the front lens strip
    g.add(rbox(0.28, 1.16, 0.2, mats.brushedAlu, 0.06, { pos: [sx * 3.84, -0.78, 1.63] }));
    g.add(rbox(0.28, 1.16, 0.2, mats.brushedAlu, 0.06, { pos: [sx * 3.84, -0.78, -1.63] }));
    g.add(box(0.22, 0.4, 0.05, mats.rubber, { pos: [sx * 3.84, -0.86, 1.5] }));
    g.add(box(0.22, 0.4, 0.05, mats.rubber, { pos: [sx * 3.84, -0.86, -1.5] }));
  }
  g.add(buildMount(mats, topY));

  return g;
}

export function buildCamera(cameraId: string, mats: MaterialLib): THREE.Group {
  const root = tag(new THREE.Group(), 'camera');
  root.name = cameraId === 'webcam' ? 'camera-webcam-root' : 'camera-zoom-root';
  root.add(cameraId === 'webcam' ? buildWebcam(mats) : buildZoomCamera(mats));
  return root;
}
