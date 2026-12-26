import * as THREE from 'three';
import type { MaterialLib } from '../materials';
import { addScrew, box, cyl, labelPlane, rbox, sphere, tag, torus, tube } from './helpers';

/**
 * Servo-rail power sources. Units = cm.
 * Scene places the root at LAYOUT.psuPos = [26, 0, 2] with identity rotation;
 * origin on the floor, front panel faces +Z, right side faces +X.
 * Output leads end near local (−5.5, 6.5, 6.5) ≈ LAYOUT.psuOutPos so the
 * wiring builder can continue the loom from there.
 */

// Output-lead end point (shared by both variants).
const OUT_END: [number, number, number] = [-5.5, 6.5, 6.5];

// ---------------------------------------------------------------- PSU

function buildPsu(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();

  // rubber feet
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(cyl(0.85, 1.0, 0.75, mats.rubber, { pos: [sx * 8, 0.38, sz * 5.2], segments: 16 }));
    }
  }

  // main case ≈ 19 × 9.0 × 13 (y 0.7..9.7), dark aluminium with brushed top
  g.add(rbox(19, 9.0, 13, mats.gunmetal, 0.6, { pos: [0, 5.2, 0] }));
  g.add(box(18.4, 0.35, 12.4, mats.brushedAlu, { pos: [0, 9.75, 0] }));
  g.add(box(19.05, 1.1, 13.05, mats.oliveMetal, { pos: [0, 1.6, 0] })); // olive base trim band

  // --- front faceplate (+Z at z ≈ 6.5..6.8) ---
  g.add(rbox(18.2, 8.2, 0.4, mats.blackAnodized, 0.25, { pos: [0, 5.3, 6.62] }));
  g.add(box(18.2, 0.5, 0.1, mats.oliveMetal, { pos: [0, 9.05, 6.85] }));
  for (const [x, y] of [[-8.6, 1.9], [8.6, 1.9], [-8.6, 8.7], [8.6, 8.7]] as const) {
    addScrew(g, x, y, 6.84, { axis: '+z', size: 0.3, headMat: mats.darkSteel });
  }

  // backlit LCD voltage/current readout (shared lcdBacklight material) + bezel
  g.add(rbox(6.8, 2.5, 0.35, mats.headerBlack, 0.15, { pos: [-3.6, 7.6, 6.9] }));
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 1.8), mats.lcdBacklight);
  lcd.position.set(-3.6, 7.6, 7.09);
  g.add(lcd);

  // trim knob (knurled: cylinder + rim teeth + pointer line)
  const knob = new THREE.Group();
  knob.position.set(2.6, 7.6, 7.05);
  knob.add(cyl(1.05, 1.15, 0.85, mats.blackAnodized, { pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0], segments: 24 }));
  knob.add(cyl(0.8, 0.8, 0.16, mats.brushedAlu, { pos: [0, 0, 0.48], rot: [Math.PI / 2, 0, 0], segments: 24 }));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    knob.add(box(0.16, 0.2, 0.7, mats.polymerDark, { pos: [Math.cos(a) * 1.12, Math.sin(a) * 1.12, 0] }));
  }
  knob.add(box(0.14, 0.7, 0.8, mats.whitePolymer, { pos: [0, 0.55, 0.1] })); // pointer
  g.add(knob);
  // small fine-adjust knob next to it
  g.add(cyl(0.55, 0.62, 0.65, mats.blackAnodized, { pos: [4.9, 7.6, 7.0], rot: [Math.PI / 2, 0, 0], segments: 18 }));
  g.add(box(0.12, 0.4, 0.6, mats.whitePolymer, { pos: [4.9, 7.95, 7.05] }));

  // status LEDs: green PWR / amber CV
  g.add(cyl(0.24, 0.28, 0.25, mats.ledGreen, { pos: [1.2, 8.5, 6.9], rot: [Math.PI / 2, 0, 0], segments: 12 }));
  g.add(cyl(0.24, 0.28, 0.25, mats.ledAmber, { pos: [2.1, 8.5, 6.9], rot: [Math.PI / 2, 0, 0], segments: 12 }));

  // --- DC output binding posts, upper-left front ---
  // Local y = 7.3 so world = LAYOUT.psuOutPos [20.0, 7.3, 8.7] (x −6.2, z +6.7).
  const post = (x: number, mat: THREE.Material): void => {
    g.add(cyl(0.62, 0.7, 0.45, mat, { pos: [x, 7.3, 6.95], rot: [Math.PI / 2, 0, 0], segments: 20 }));
    g.add(cyl(0.3, 0.3, 0.7, mats.brass, { pos: [x, 7.3, 7.35], rot: [Math.PI / 2, 0, 0], segments: 14 }));
    g.add(torus(0.42, 0.12, mat, { pos: [x, 7.3, 7.25] }));
    g.add(sphere(0.42, mat, { pos: [x, 7.3, 7.72] }));
  };
  post(-6.95, mats.wireBlack); // black (−) left
  post(-5.45, mats.wireRed); // red (+) right — this post is the wiring anchor
  // short wire boots leaving the posts, curving down/out of the front panel
  g.add(
    tube(
      [
        [-5.45, 7.3, 7.9],
        [-5.3, 6.9, 8.6],
        [-5.2, 6.5, 9.2],
      ],
      0.26,
      mats.wireRed,
    ),
  );
  g.add(
    tube(
      [
        [-6.95, 7.3, 7.9],
        [-7.1, 6.85, 8.55],
        [-7.0, 6.45, 9.15],
      ],
      0.26,
      mats.wireBlack,
    ),
  );

  // red illuminated rocker power switch, front-right lower
  g.add(rbox(1.35, 2.1, 0.35, mats.headerBlack, 0.12, { pos: [7.6, 3.4, 6.9] }));
  const rockerMesh = rbox(0.95, 1.7, 0.5, mats.redButton, 0.15, { pos: [7.6, 3.4, 7.12] });
  rockerMesh.rotation.x = -0.12;
  g.add(rockerMesh);
  g.add(
    labelPlane('I\nO', {
      width: 0.6,
      height: 1.3,
      pos: [7.6, 3.4, 7.4],
      color: '#ffffff',
      fontSize: 140,
      weight: 800,
    }),
  );

  // IEC mains inlet, front-right upper corner
  g.add(rbox(2.1, 1.7, 0.35, mats.headerBlack, 0.12, { pos: [7.6, 6.9, 6.9] }));
  g.add(box(1.3, 1.0, 0.12, mats.polymerDark, { pos: [7.6, 6.9, 7.08] }));
  for (const dx of [-0.35, 0.35]) {
    g.add(box(0.22, 0.55, 0.14, mats.rubber, { pos: [7.6 + dx, 6.75, 7.16] }));
  }
  g.add(box(0.22, 0.5, 0.14, mats.rubber, { pos: [7.6, 7.2, 7.16] }));

  // earth / GND terminal (green-yellow post) beside the outputs
  g.add(cyl(0.4, 0.48, 0.5, mats.wireGreen, { pos: [-6.2, 5.5, 6.95], rot: [Math.PI / 2, 0, 0], segments: 16 }));
  g.add(cyl(0.2, 0.2, 0.5, mats.brass, { pos: [-6.2, 5.5, 7.3], rot: [Math.PI / 2, 0, 0], segments: 10 }));

  // front labels
  g.add(
    labelPlane('REGULATED SERVO PSU', {
      width: 6.4,
      height: 0.85,
      pos: [-3.4, 9.35, 6.92],
      color: '#e8edf2',
      fontSize: 78,
      weight: 800,
    }),
  );
  g.add(
    labelPlane('7.4V / 12V · 10A · CV/CC', {
      width: 4.6,
      height: 0.6,
      pos: [3.2, 8.65, 6.88],
      color: '#9fd8a8',
      font: 'mono',
      fontSize: 66,
    }),
  );
  g.add(
    labelPlane('DC OUTPUT  +  −', {
      width: 3.6,
      height: 0.55,
      pos: [-6.2, 6.35, 6.92],
      color: '#f1f5f9',
      fontSize: 70,
    }),
  );
  g.add(
    labelPlane('SERVO RAIL', {
      width: 2.6,
      height: 0.5,
      pos: [-6.2, 4.55, 6.92],
      color: '#f5d76e',
      fontSize: 76,
      weight: 800,
    }),
  );
  g.add(
    labelPlane('PWR   CV', {
      width: 1.9,
      height: 0.4,
      pos: [1.65, 5.9, 6.88],
      color: '#aeb9c4',
      font: 'mono',
      fontSize: 64,
    }),
  );

  // --- top carry handle: two posts + grip bar (top ≤ y 11) ---
  for (const sx of [-1, 1]) {
    g.add(box(0.9, 1.1, 1.3, mats.darkSteel, { pos: [sx * 6.5, 10.35, 0] }));
    g.add(cyl(0.3, 0.3, 0.9, mats.steel, { pos: [sx * 6.5, 10.95, 0], segments: 12 }));
  }
  g.add(cyl(0.42, 0.42, 13.6, mats.rubber, { pos: [0, 10.95, 0], rot: [0, 0, Math.PI / 2], segments: 18 }));

  // --- ventilation slots: top panel + right side ---
  for (let i = 0; i < 6; i++) {
    g.add(box(6.5, 0.12, 0.55, mats.rubber, { pos: [0, 9.95, -4.6 + i * 1.5] }));
  }
  g.add(rbox(0.2, 5.2, 8.5, mats.blackAnodized, 0.08, { pos: [9.52, 5.6, 2.8] }));
  for (let i = 0; i < 5; i++) {
    g.add(box(0.14, 0.42, 7.6, mats.rubber, { pos: [9.66, 3.9 + i * 0.95, 2.8] }));
  }

  // --- circular fan grille on the +X side ---
  const fan = new THREE.Group();
  fan.position.set(9.55, 6.2, -3.4);
  fan.add(cyl(2.7, 2.7, 0.25, mats.rubber, { pos: [0, 0, 0], rot: [0, 0, Math.PI / 2], segments: 28 }));
  fan.add(cyl(2.35, 2.35, 0.3, mats.polymerDark, { pos: [0.06, 0, 0], rot: [0, 0, Math.PI / 2], segments: 28 }));
  const ring = torus(2.5, 0.14, mats.steel, { pos: [0.22, 0, 0] });
  ring.rotation.y = Math.PI / 2;
  fan.add(ring);
  for (let i = 0; i < 3; i++) {
    const spoke = box(0.1, 4.7, 0.16, mats.darkSteel, { pos: [0.2, 0, 0] });
    spoke.rotation.x = (i * Math.PI) / 3;
    fan.add(spoke);
  }
  fan.add(cyl(0.75, 0.75, 0.4, mats.blackAnodized, { pos: [0.18, 0, 0], rot: [0, 0, Math.PI / 2], segments: 18 }));
  g.add(fan);

  // rear panel hint: AC cable gland stub at the back-left
  g.add(cyl(0.45, 0.5, 0.9, mats.blackAnodized, { pos: [-7, 3.5, -6.8], rot: [Math.PI / 2, 0, 0], segments: 6 }));
  g.add(
    tube(
      [
        [-7, 3.5, -7.2],
        [-7.6, 2.2, -8.4],
        [-7.2, 0.8, -9.4],
      ],
      0.3,
      mats.wireBlack,
    ),
  );

  return tag(g, 'power');
}

// ---------------------------------------------------------------- battery + regulator

function buildBattery(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();

  // rubber feet + dark floor tray ≈ 18 × 12 with raised lips
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(box(1.4, 0.5, 1.4, mats.rubber, { pos: [sx * 8, 0.25, sz * 5] }));
    }
  }
  g.add(rbox(18, 0.8, 12, mats.darkSteel, 0.3, { pos: [0, 0.85, 0] }));
  g.add(box(18, 0.4, 12, mats.rubber, { pos: [0, 1.35, 0] })); // tray liner
  g.add(box(18, 1.3, 0.5, mats.darkSteel, { pos: [0, 1.6, 5.85] })); // front lip
  g.add(box(18, 1.3, 0.5, mats.darkSteel, { pos: [0, 1.6, -5.85] })); // rear lip
  g.add(box(0.5, 1.3, 12, mats.darkSteel, { pos: [-8.85, 1.6, 0] }));
  g.add(box(0.5, 1.3, 12, mats.darkSteel, { pos: [8.85, 1.6, 0] }));
  g.add(
    labelPlane('3S LiPo · SERVO RAIL SUPPLY', {
      width: 7,
      height: 0.8,
      pos: [0, 1.6, 6.13],
      color: '#dfe6ee',
      fontSize: 72,
      weight: 800,
    }),
  );

  // --- 3S LiPo brick ≈ 11.5 × 4.2 × 6.5 in black/blue shrink film (rear-left of tray) ---
  const pack = new THREE.Group();
  pack.position.set(-2.6, 3.6, -1.6);
  pack.add(rbox(11.5, 4.2, 6.5, mats.blackPolymer, 0.55, { pos: [0, 0, 0] }));
  pack.add(box(11.56, 4.26, 1.4, mats.blueMetal, { pos: [0, 0, -1.2] })); // blue shrink band
  pack.add(box(0.35, 4.26, 6.56, mats.blueMetal, { pos: [-3.4, 0, 0] })); // shrink seam bands
  pack.add(box(0.35, 4.26, 6.56, mats.blueMetal, { pos: [3.4, 0, 0] }));
  // cell segment seams on top
  for (const dx of [-1.9, 1.9]) {
    pack.add(box(0.22, 0.14, 6.4, mats.rubber, { pos: [dx, 2.14, 0] }));
  }
  // rating decal on the front face
  pack.add(
    labelPlane('3S LiPo 11.1V 5200mAh 25C', {
      width: 9.4,
      height: 1.5,
      pos: [0, 0.35, 3.28],
      color: '#ffffff',
      bg: '#1d3a6e',
      border: '#dfe9f5',
      font: 'mono',
      fontSize: 72,
      weight: 800,
    }),
  );
  pack.add(
    labelPlane('FLAMMABLE PACK', {
      width: 5.4,
      height: 0.8,
      pos: [0, -1.35, 3.28],
      color: '#ffd76e',
      fontSize: 72,
      weight: 800,
    }),
  );
  // main leads leaving the pack's right end: red/black to a yellow XT60
  pack.add(
    tube(
      [
        [5.7, 0.9, 1.2],
        [7.0, 0.7, 2.2],
        [7.6, 0.4, 3.2],
      ],
      0.3,
      mats.wireRed,
    ),
  );
  pack.add(
    tube(
      [
        [5.7, 0.2, 0.6],
        [6.9, 0.0, 1.6],
        [7.5, -0.2, 2.8],
      ],
      0.3,
      mats.wireBlack,
    ),
  );
  // XT60 connector (yellow housing + dark face) at the lead ends
  pack.add(box(1.0, 0.95, 1.5, mats.foamYellow, { pos: [7.85, 0.1, 3.05] }));
  pack.add(box(0.8, 0.75, 0.12, mats.rubber, { pos: [7.85, 0.1, 3.84] }));
  // balance lead: multi-colour wires + white JST-XH plug on top of the pack
  const balPts: Array<[number, number, number]> = [
    [2.8, 2.1, -1.5],
    [3.6, 2.6, -0.8],
    [4.1, 2.5, 0.2],
  ];
  pack.add(tube(balPts, 0.09, mats.wireRed));
  pack.add(
    tube(
      balPts.map(([x, y, z]) => [x, y - 0.18, z - 0.15] as [number, number, number]),
      0.09,
      mats.wireWhite,
    ),
  );
  pack.add(
    tube(
      balPts.map(([x, y, z]) => [x, y - 0.36, z - 0.3] as [number, number, number]),
      0.09,
      mats.wireBlue,
    ),
  );
  pack.add(box(1.5, 0.5, 0.85, mats.plasticWhite, { pos: [4.45, 2.45, 0.3] }));
  pack.add(box(1.3, 0.28, 0.6, mats.headerBlack, { pos: [4.45, 2.45, 0.78] }));
  g.add(pack);

  // --- voltage regulator unit: finned heatsink block + PCB on the right of the tray ---
  const reg = new THREE.Group();
  reg.position.set(4.6, 1.55, 2.6);
  // heatsink block with vertical fins
  reg.add(box(6.4, 1.0, 4.4, mats.gunmetal, { pos: [0, 0.5, 0] }));
  for (let i = 0; i < 6; i++) {
    reg.add(box(0.18, 0.9, 4.2, mats.darkSteel, { pos: [-2.9 + i * 1.15, 1.35, 0] }));
  }
  // carrier PCB ≈ 8 × 5 lying on the heatsink
  reg.add(box(8.0, 0.18, 5.0, mats.pcbBlack, { pos: [0, 1.95, 0] }));
  // big toroidal inductor (copper + dark core)
  reg.add(cyl(0.5, 0.5, 0.8, mats.chipBlack, { pos: [-2.4, 2.45, -1.0], segments: 16 }));
  reg.add(torus(0.85, 0.34, mats.copper, { pos: [-2.4, 2.5, -1.0], rot: [Math.PI / 2, 0, 0] }));
  // electrolytic capacitors (upright cans with silver tops)
  for (const [cx, cz] of [[-0.6, -1.4], [1.4, -1.4]] as const) {
    reg.add(cyl(0.55, 0.55, 1.5, mats.blackAnodized, { pos: [cx, 2.8, cz], segments: 18 }));
    reg.add(cyl(0.5, 0.5, 0.12, mats.chipSilver, { pos: [cx, 3.6, cz], segments: 18 }));
    reg.add(box(0.7, 0.08, 0.12, mats.darkSteel, { pos: [cx, 3.67, cz] }));
  }
  // MOSFETs on a small finned strip
  reg.add(box(2.6, 0.5, 0.9, mats.darkSteel, { pos: [0.4, 2.3, 0.9] }));
  for (let i = 0; i < 3; i++) {
    reg.add(box(0.7, 0.35, 0.7, mats.chipBlack, { pos: [-0.4 + i * 0.85, 2.7, 0.9] }));
  }
  // 2-pin green screw terminals: IN (rear) / OUT (front)
  for (const [tz, lbl] of [[-2.0, 'IN'], [2.0, 'OUT']] as const) {
    reg.add(box(2.2, 1.0, 0.9, mats.tealPolymer, { pos: [2.6, 2.5, tz] }));
    for (const dx of [-0.55, 0.55]) {
      reg.add(cyl(0.22, 0.22, 0.16, mats.chipSilver, { pos: [2.6 + dx, 3.05, tz], segments: 12 }));
    }
    reg.add(
      labelPlane(lbl, {
        width: 0.9,
        height: 0.4,
        pos: [2.6, 2.55, tz + (tz < 0 ? -0.52 : 0.52)],
        rot: tz < 0 ? [0, Math.PI, 0] : [0, 0, 0],
        color: '#ffffff',
        fontSize: 120,
        weight: 800,
      }),
    );
  }
  // LED display block + status LEDs
  reg.add(box(2.0, 0.35, 1.1, mats.headerBlack, { pos: [-2.2, 2.2, 1.5] }));
  reg.add(box(1.7, 0.38, 0.8, mats.lcdBacklight, { pos: [-2.2, 2.22, 1.5] }));
  reg.add(box(0.4, 0.18, 0.3, mats.ledGreen, { pos: [-1.0, 2.15, 1.5] }));
  reg.add(box(0.4, 0.18, 0.3, mats.ledRed, { pos: [-0.5, 2.15, 1.5] }));
  // flat silkscreen decals on the PCB top
  reg.add(
    labelPlane('8A BUCK-BOOST · SERVO RAIL', {
      width: 4.6,
      height: 0.6,
      pos: [0.2, 2.06, -0.2],
      rot: [-Math.PI / 2, 0, 0],
      color: '#ffffff',
      fontSize: 66,
      weight: 800,
    }),
  );
  reg.add(
    labelPlane('7.4V / 12V OUT', {
      width: 2.6,
      height: 0.5,
      pos: [2.6, 2.06, 1.0],
      rot: [-Math.PI / 2, 0, 0],
      color: '#9fd8a8',
      font: 'mono',
      fontSize: 80,
      weight: 800,
    }),
  );
  g.add(reg);

  // --- interconnect wiring: pack XT60 → regulator IN; regulator OUT → loom end ---
  g.add(
    tube(
      [
        [4.9, 3.9, 1.9],
        [6.2, 3.7, 1.4],
        [7.15, 3.95, 0.75],
      ],
      0.28,
      mats.wireRed,
    ),
  );
  g.add(
    tube(
      [
        [4.9, 3.5, 1.4],
        [6.1, 3.3, 1.05],
        [7.05, 3.85, 0.55],
      ],
      0.28,
      mats.wireBlack,
    ),
  );
  // inline blade-fuse holder on the red input lead (yellow cap + glass window)
  g.add(cyl(0.32, 0.32, 1.5, mats.glass, { pos: [6.05, 3.25, 1.55], rot: [0, 0, Math.PI / 2.4], segments: 14 }));
  g.add(cyl(0.36, 0.36, 0.4, mats.foamYellow, { pos: [6.75, 3.12, 1.15], rot: [0, 0, Math.PI / 2.4], segments: 12 }));
  // heavy red/black output leads from the regulator OUT terminal to OUT_END
  g.add(
    tube(
      [
        [7.2, 4.2, 4.6],
        [4.5, 5.3, 6.0],
        [1.0, 6.0, 6.6],
        [-3.6, 6.4, 6.6],
        [OUT_END[0], OUT_END[1], OUT_END[2]],
      ],
      0.3,
      mats.wireRed,
    ),
  );
  g.add(
    tube(
      [
        [7.2, 3.7, 4.5],
        [4.4, 4.7, 5.9],
        [0.9, 5.4, 6.5],
        [-3.7, 5.8, 6.5],
        [OUT_END[0], OUT_END[1] - 0.55, OUT_END[2]],
      ],
      0.3,
      mats.wireBlack,
    ),
  );
  // ferrule + heatshrink at both output lead ends
  for (const [ex, ey, ez] of [
    [OUT_END[0], OUT_END[1], OUT_END[2]],
    [OUT_END[0], OUT_END[1] - 0.55, OUT_END[2]],
  ] as const) {
    g.add(cyl(0.3, 0.34, 0.7, mats.heatshrink, { pos: [ex + 0.35, ey, ez], rot: [0, 0, Math.PI / 2], segments: 12 }));
    g.add(cyl(0.18, 0.18, 0.5, mats.copper, { pos: [ex - 0.15, ey, ez], rot: [0, 0, Math.PI / 2], segments: 8 }));
  }
  // cable tie bundling the output pair mid-run
  g.add(torus(0.62, 0.1, mats.plasticWhite, { pos: [0.9, 5.7, 6.55], rot: [0, Math.PI / 2, 0] }));

  // low-voltage alarm buzzer (small black cylinder, tray front-right corner)
  g.add(cyl(0.75, 0.85, 0.6, mats.blackAnodized, { pos: [7.3, 1.85, 4.6], segments: 18 }));
  g.add(cyl(0.45, 0.45, 0.16, mats.rubber, { pos: [7.3, 2.2, 4.6], segments: 14 }));
  g.add(
    tube(
      [
        [7.3, 1.7, 4.6],
        [6.4, 2.2, 3.6],
        [5.4, 2.6, 2.8],
      ],
      0.1,
      mats.wireRed,
    ),
  );
  g.add(
    labelPlane('LOW-V ALARM', {
      width: 2.2,
      height: 0.45,
      pos: [7.3, 1.7, 5.35],
      rot: [-Math.PI / 2, 0, 0],
      color: '#f5d76e',
      fontSize: 76,
      weight: 800,
    }),
  );

  return tag(g, 'power');
}

// ---------------------------------------------------------------- public API

export function buildPower(powerId: string, mats: MaterialLib): THREE.Group {
  const inner = powerId === 'battery' ? buildBattery(mats) : buildPsu(mats);
  return tag(inner, 'power');
}
