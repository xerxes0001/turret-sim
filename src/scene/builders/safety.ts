import * as THREE from 'three';
import type { MaterialLib } from '../materials';
import { addScrew, box, cyl, labelPlane, lathe, rbox, tag, torus, tube } from './helpers';

/**
 * Console safety devices. Units = cm.
 * Scene anchors (LAYOUT): cutoff [12.2,26.4,5.2], estop [12.2,19.6,5.6],
 * goggles [12.0,32.1,6.8]. Device backs sit against the console backplate
 * (front plane z ≈ 3.5 world; shelf top y ≈ 31.2 world). Origins = device centre
 * (goggles: resting centre).
 */

export interface SafetyBuild {
  cutoff: THREE.Group;
  estop: THREE.Group;
  goggles: THREE.Group;
}

// ---------------------------------------------------------------- cutoff

function buildCutoff(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();

  // rear mounting flange + main ABS enclosure (7.0 × 4.6 × 3.0, z −1.5..+1.5)
  g.add(box(7.7, 5.3, 0.35, mats.darkSteel, { pos: [0, 0, -1.62] }));
  g.add(rbox(7.0, 4.6, 3.0, mats.blackPolymer, 0.35, { pos: [0, 0, 0] }));
  // lid seam + slight front bevel plate
  g.add(box(6.7, 4.3, 0.12, mats.polymerDark, { pos: [0, 0, 1.52] }));
  for (const [x, y] of [[-3.35, -2.35], [3.35, -2.35], [-3.35, 2.35], [3.35, 2.35]] as const) {
    addScrew(g, x, y, -1.44, { axis: '+z', size: 0.3, headMat: mats.darkSteel });
  }

  // --- left: DPST illuminated rocker switch ---
  const rocker = new THREE.Group();
  rocker.position.set(-1.75, 0.25, 1.58);
  rocker.add(rbox(2.1, 2.7, 0.4, mats.blackAnodized, 0.18, { pos: [0, 0, 0.1] }));
  const toggle = rbox(1.55, 2.15, 0.55, mats.redButton, 0.2, { pos: [0, 0, 0.42] });
  toggle.rotation.x = -0.14; // latched ON tilt
  rocker.add(toggle);
  // I / O markings on the toggle face
  rocker.add(
    labelPlane('I\nO', {
      width: 0.85,
      height: 1.7,
      pos: [0, 0, 0.72],
      color: '#ffffff',
      fontSize: 150,
      weight: 800,
    }),
  );
  // red glow window at the top of the bezel
  rocker.add(box(0.9, 0.28, 0.1, mats.ledRed, { pos: [0, 1.18, 0.32] }));
  g.add(rocker);

  // --- right: glass fuse in a bayonet holder (horizontal cartridge) ---
  const fuse = new THREE.Group();
  fuse.position.set(1.85, 0.25, 1.75);
  // glass barrel along X (~2.2 long overall)
  fuse.add(cyl(0.32, 0.32, 1.55, mats.glass, { pos: [0, 0, 0.25], rot: [0, 0, Math.PI / 2], segments: 18 }));
  // fusible link visible inside the glass
  fuse.add(cyl(0.07, 0.07, 1.45, mats.copper, { pos: [0, 0, 0.25], rot: [0, 0, Math.PI / 2], segments: 8 }));
  // metal end caps
  fuse.add(cyl(0.38, 0.38, 0.38, mats.chrome, { pos: [-0.95, 0, 0.25], rot: [0, 0, Math.PI / 2], segments: 18 }));
  fuse.add(cyl(0.38, 0.38, 0.38, mats.chrome, { pos: [0.95, 0, 0.25], rot: [0, 0, Math.PI / 2], segments: 18 }));
  // bayonet holder blocks + knurled cap at the right end
  fuse.add(box(0.5, 0.85, 0.5, mats.blackAnodized, { pos: [-1.25, 0, 0.1] }));
  fuse.add(box(0.5, 0.85, 0.5, mats.blackAnodized, { pos: [1.25, 0, 0.1] }));
  fuse.add(cyl(0.46, 0.46, 0.45, mats.blackAnodized, { pos: [1.55, 0, 0.1], rot: [0, 0, Math.PI / 2], segments: 12 }));
  fuse.add(box(0.7, 0.2, 0.55, mats.polymerDark, { pos: [0, -0.55, 0.05] }));
  g.add(fuse);

  // labels + warning stripe
  g.add(
    labelPlane('MAIN POWER', {
      width: 2.2,
      height: 0.42,
      pos: [-1.75, 1.95, 1.62],
      color: '#f1f5f9',
      fontSize: 72,
    }),
  );
  g.add(
    labelPlane('5A FUSE', {
      width: 1.7,
      height: 0.42,
      pos: [1.85, 1.95, 1.62],
      color: '#f1f5f9',
      fontSize: 72,
    }),
  );
  g.add(box(6.4, 0.38, 0.06, mats.yellowSafety, { pos: [0, -1.45, 1.6] }));
  // hazard ticks on the stripe
  for (let i = 0; i < 5; i++) {
    const t = box(0.3, 0.38, 0.07, mats.blackPolymer, { pos: [-2.4 + i * 1.2, -1.45, 1.61] });
    t.rotation.z = 0.6;
    g.add(t);
  }
  g.add(
    labelPlane('SERVO RAIL CUTOFF', {
      width: 3.4,
      height: 0.44,
      pos: [0, -1.98, 1.62],
      color: '#f5d76e',
      fontSize: 64,
    }),
  );

  // cable gland on the bottom-left + short red/black wire stubs heading back/down
  g.add(cyl(0.38, 0.42, 0.7, mats.blackAnodized, { pos: [-2.2, -2.5, -0.2], segments: 6 }));
  g.add(cyl(0.3, 0.34, 0.5, mats.rubber, { pos: [-2.2, -2.95, -0.2], segments: 12 }));
  g.add(
    tube(
      [
        [-2.2, -3.1, -0.2],
        [-2.3, -3.7, -0.8],
        [-2.0, -4.0, -1.6],
      ],
      0.13,
      mats.wireRed,
    ),
  );
  g.add(
    tube(
      [
        [-2.05, -3.1, -0.35],
        [-2.15, -3.6, -0.9],
        [-1.85, -3.85, -1.7],
      ],
      0.13,
      mats.wireBlack,
    ),
  );
  return tag(g, 'safety-cutoff');
}

// ---------------------------------------------------------------- e-stop

function buildEstop(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();

  // dark back plate + 4 corner screws (back at local z ≈ −2.25 → world ≈ 3.35)
  g.add(box(6.7, 6.7, 0.35, mats.darkSteel, { pos: [0, 0, -2.1] }));
  // yellow ABS station box 6.2 × 6.2 × 4.2 (z −2.1..+2.1)
  g.add(rbox(6.2, 6.2, 4.2, mats.yellowSafety, 0.5, { pos: [0, 0, 0] }));
  // slightly proud front bezel ring
  g.add(rbox(5.2, 5.2, 0.35, mats.yellowSafety, 0.4, { pos: [0, 0, 2.15] }));
  for (const [x, y] of [[-2.75, -2.75], [2.75, -2.75], [-2.75, 2.75], [2.75, 2.75]] as const) {
    addScrew(g, x, y, 2.3, { axis: '+z', size: 0.32, headMat: mats.darkSteel });
  }

  // raised legend plate backers behind the decals
  g.add(box(4.7, 1.1, 0.14, mats.foamYellow, { pos: [0, 2.35, 2.3] }));
  g.add(box(3.9, 0.85, 0.14, mats.foamYellow, { pos: [0, -2.35, 2.3] }));

  // legend plates (top/bottom of the button axis)
  g.add(
    labelPlane('EMERGENCY STOP', {
      width: 4.4,
      height: 0.85,
      pos: [0, 2.35, 2.4],
      color: '#141414',
      bg: '#f7c948',
      border: '#141414',
      fontSize: 84,
      weight: 800,
    }),
  );
  g.add(
    labelPlane('TWIST TO RELEASE', {
      width: 3.6,
      height: 0.62,
      pos: [0, -2.35, 2.4],
      color: '#141414',
      bg: '#f7c948',
      border: '#141414',
      fontSize: 72,
      weight: 700,
    }),
  );

  // chrome collar + black gasket + red stem + mushroom head (≈ Ø4.0)
  g.add(cyl(2.35, 2.45, 0.5, mats.chrome, { pos: [0, 0, 2.45], rot: [Math.PI / 2, 0, 0], segments: 32 }));
  g.add(cyl(2.1, 2.1, 0.22, mats.rubber, { pos: [0, 0, 2.72], rot: [Math.PI / 2, 0, 0], segments: 32 }));
  g.add(cyl(1.05, 1.15, 0.85, mats.redButton, { pos: [0, 0, 3.05], rot: [Math.PI / 2, 0, 0], segments: 24 }));
  // mushroom cap: lathe dome (profile radius,y) turned to face +Z
  const cap = lathe(
    [
      [0.0, 0.0],
      [1.35, 0.02],
      [1.85, 0.12],
      [2.0, 0.32],
      [2.02, 0.55],
      [1.8, 0.85],
      [1.2, 1.08],
      [0.0, 1.18],
    ],
    mats.redButton,
    { segments: 36 },
  );
  cap.rotation.x = Math.PI / 2; // lathe +Y axis -> +Z
  cap.position.set(0, 0, 2.85);
  g.add(cap);
  // cap rim highlight torus
  g.add(torus(1.92, 0.13, mats.redPaint, { pos: [0, 0, 3.35] }));
  // twist-to-release arrow arcs printed around the collar
  const arrow1 = torus(2.62, 0.09, mats.blackPolymer, { pos: [0, 0, 2.42], arc: 1.15 });
  arrow1.rotation.z = 0.7;
  g.add(arrow1);
  const arrow2 = torus(2.62, 0.09, mats.blackPolymer, { pos: [0, 0, 2.42], arc: 1.15 });
  arrow2.rotation.z = 0.7 + Math.PI;
  g.add(arrow2);

  // side cable gland (right face) + clamp saddle + strain-relief rings + cable stub
  g.add(cyl(0.4, 0.44, 0.7, mats.blackAnodized, { pos: [3.3, -1.6, 0], rot: [0, 0, Math.PI / 2], segments: 6 }));
  g.add(box(0.55, 1.05, 1.25, mats.darkSteel, { pos: [3.18, -1.6, 0] }));
  g.add(torus(0.3, 0.09, mats.rubber, { pos: [3.72, -1.66, -0.14], rot: [0, Math.PI / 2, 0] }));
  g.add(torus(0.3, 0.09, mats.rubber, { pos: [3.95, -1.78, -0.38], rot: [0, Math.PI / 2, 0] }));
  g.add(
    tube(
      [
        [3.6, -1.6, 0],
        [4.3, -1.9, -0.5],
        [4.5, -2.8, -1.4],
        [4.2, -3.6, -2.2],
      ],
      0.22,
      mats.wireBlack,
    ),
  );
  return tag(g, 'safety-estop');
}

// ---------------------------------------------------------------- goggles

function buildGoggles(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();

  // The lens assembly faces +Z; lowest point ≈ local y −0.9 (lens lobe bottoms
  // and the drooped rear strap) so that, at the scene anchor y = 32.1, the
  // goggles rest on the shelf top (y = 31.2).
  const lensY = 1.0;

  // two-lobe clear lens: twin flattened spheres + a shallow bridge piece
  for (const sx of [-1, 1]) {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(2.05, 28, 18), mats.safetyGlass);
    lobe.scale.set(1.45, 0.92, 0.62);
    lobe.position.set(sx * 2.75, lensY, 0.55);
    lobe.rotation.y = -sx * 0.18; // wrap-around cue
    g.add(lobe);
  }
  const bridge = rbox(2.4, 1.5, 0.9, mats.safetyGlass, 0.4, { pos: [0, lensY + 0.25, 0.55] });
  g.add(bridge);
  // inner foam gasket shadow behind the lens (dark, helps the clear lens read)
  for (const sx of [-1, 1]) {
    const pad = rbox(4.6, 2.4, 0.5, mats.polymerDark, 0.35, { pos: [sx * 2.4, lensY - 0.1, -0.55] });
    pad.rotation.y = -sx * 0.22;
    g.add(pad);
  }

  // brow frame bar across the top (with brow foam behind it)
  const brow = rbox(11.4, 1.05, 1.15, mats.blackPolymer, 0.4, { pos: [0, lensY + 1.55, 0.75] });
  brow.rotation.x = 0.18;
  g.add(brow);
  g.add(rbox(10.6, 0.85, 0.7, mats.gripRubber, 0.3, { pos: [0, lensY + 1.3, -0.05] }));

  // side shields / temple hinge blocks wrapping back from each end
  for (const sx of [-1, 1]) {
    const side = rbox(0.85, 2.5, 2.6, mats.blackPolymer, 0.3, { pos: [sx * 5.55, lensY + 0.45, -0.35] });
    side.rotation.y = sx * 0.25;
    g.add(side);
    // hinge screw
    g.add(cyl(0.22, 0.22, 0.3, mats.chrome, { pos: [sx * 5.95, lensY + 1.15, 0.55], rot: [0, 0, Math.PI / 2], segments: 12 }));
  }

  // lower rim: two curved tube runs leaving a nose-bridge notch in the middle
  g.add(
    tube(
      [
        [-5.3, lensY - 0.55, 0.75],
        [-3.4, lensY - 0.95, 1.25],
        [-1.5, lensY - 1.0, 1.35],
        [-0.7, lensY - 0.55, 1.2],
      ],
      0.3,
      mats.polymerDark,
    ),
  );
  g.add(
    tube(
      [
        [5.3, lensY - 0.55, 0.75],
        [3.4, lensY - 0.95, 1.25],
        [1.5, lensY - 1.0, 1.35],
        [0.7, lensY - 0.55, 1.2],
      ],
      0.3,
      mats.polymerDark,
    ),
  );
  // nose pad in the notch
  g.add(rbox(1.1, 0.85, 0.55, mats.gripRubber, 0.25, { pos: [0, lensY - 0.35, 0.75] }));

  // indirect vent slots on the brow top + side shields
  for (let i = -2; i <= 2; i++) {
    g.add(box(0.75, 0.16, 0.5, mats.rubber, { pos: [i * 1.9, lensY + 2.05, 0.55], rot: [0.35, 0, 0] }));
  }
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      g.add(box(0.14, 0.6, 0.16, mats.rubber, { pos: [sx * 5.98, lensY + 0.75 - i * 0.8, -0.3] }));
    }
  }

  // brand / rating decal on the brow
  g.add(
    labelPlane('Z87.1', {
      width: 1.7,
      height: 0.55,
      pos: [3.6, lensY + 1.5, 1.42],
      color: '#e8edf2',
      font: 'mono',
      fontSize: 110,
      weight: 800,
    }),
  );
  g.add(
    labelPlane('IMPACT RATED', {
      width: 2.2,
      height: 0.4,
      pos: [-3.4, lensY + 1.5, 1.42],
      color: '#9fb0c0',
      fontSize: 62,
    }),
  );

  // temple arms running back from the side shields + strap sliders at the joints
  for (const sx of [-1, 1]) {
    const arm = rbox(0.55, 0.7, 3.4, mats.blackPolymer, 0.25, { pos: [sx * 5.9, lensY + 0.55, -2.3] });
    arm.rotation.y = -sx * 0.12;
    g.add(arm);
    g.add(box(0.95, 0.85, 0.45, mats.polymerDark, { pos: [sx * 5.8, lensY + 0.9, -1.45] }));
  }
  // clamp posts tying the brow frame down onto the lens top edge
  for (const cx of [-3.2, 0, 3.2]) {
    g.add(box(0.55, 0.85, 0.55, mats.blackPolymer, { pos: [cx, lensY + 1.12, 1.05] }));
  }

  // elastic headband: tube loop curling behind the lens, drooping to rest on the shelf
  g.add(
    tube(
      [
        [-5.7, lensY + 0.9, -1.35],
        [-6.3, lensY - 0.2, -3.1],
        [-4.2, lensY - 0.95, -4.3],
        [-1.4, lensY - 1.55, -4.6],
        [1.4, lensY - 1.55, -4.6],
        [4.2, lensY - 0.95, -4.3],
        [6.3, lensY - 0.2, -3.1],
        [5.7, lensY + 0.9, -1.35],
      ],
      0.34,
      mats.polymerGray,
    ),
  );
  // adjuster buckle at the back of the band, resting on the shelf
  g.add(box(1.15, 0.75, 0.5, mats.blackPolymer, { pos: [0, lensY - 1.5, -4.62] }));
  g.add(box(0.7, 0.35, 0.56, mats.darkSteel, { pos: [0, lensY - 1.5, -4.62] }));

  return tag(g, 'safety-goggles');
}

// ---------------------------------------------------------------- public API

export function buildSafety(mats: MaterialLib): SafetyBuild {
  return {
    cutoff: buildCutoff(mats),
    estop: buildEstop(mats),
    goggles: buildGoggles(mats),
  };
}
