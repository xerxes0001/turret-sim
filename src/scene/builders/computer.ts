import * as THREE from 'three';
import type { MaterialLib } from '../materials';
import { box, cyl, labelPlane, rbox, tag, tube } from './helpers';

/**
 * Operator desk + vision host (laptop / Raspberry Pi 5 / Jetson Orin Nano).
 * Units = cm. Scene places the group at LAYOUT.deskPos = [38, 0, 12] with
 * rotation.y ≈ 0.26; everything here is in desk-local coords (floor y = 0,
 * table top y = 24.0, +Z toward the operator/camera).
 *
 * Screen contract: the returned `screenMesh` is a plane whose material is
 * UNIQUE to this build (MeshStandardMaterial, userData.ownMaterial = true on
 * both the mesh and the material) and carries userData.isFeedScreen = true.
 * The scene replaces its map/emissiveMap with the live feed and disposes it
 * (via ownMaterial) when the computer option changes.
 */

export interface ComputerBuild {
  group: THREE.Group;
  screenMesh: THREE.Mesh | null;
  screenWidth: number;
  screenHeight: number;
}

/** The one unique feed-screen material used for every variant. */
function feedScreenMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: 0x05080c,
    roughness: 0.22,
    metalness: 0.1,
    emissive: 0x0a1c2c,
    emissiveIntensity: 0.5,
  });
  m.userData.ownMaterial = true;
  return m;
}

/** Feed screen plane (XY, facing +Z) with the unique material. */
function feedScreen(width: number, height: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), feedScreenMaterial());
  m.userData.isFeedScreen = true;
  m.userData.ownMaterial = true;
  return m;
}

// ---------------------------------------------------------------- desk

/** Folding operator stand shared by all three computer variants. */
function buildDesk(g: THREE.Group, mats: MaterialLib): void {
  // table top: dark slab (top surface y = 24.0) with olive edge trim + rubber mat
  g.add(rbox(34, 2.2, 24, mats.polymerDark, 0.35, { pos: [0, 22.9, 0] }));
  g.add(box(34, 0.5, 0.35, mats.oliveMetal, { pos: [0, 23.4, 12.0] })); // front edge trim
  g.add(box(30, 0.16, 19, mats.gripRubber, { pos: [0, 24.08, 0.5] })); // desk mat
  g.add(
    labelPlane('VISION HOST', {
      width: 8,
      height: 1.1,
      pos: [0, 22.9, 12.22],
      color: '#dfe6ee',
      fontSize: 84,
      weight: 800,
    }),
  );

  // 4 tubular square legs + cross braces + rubber feet
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(box(1.7, 21.8, 1.7, mats.darkSteel, { pos: [sx * 15.2, 10.9, sz * 10.2] }));
      g.add(cyl(1.15, 1.3, 0.8, mats.rubber, { pos: [sx * 15.2, 0.4, sz * 10.2], segments: 16 }));
      g.add(cyl(0.55, 0.55, 0.5, mats.steel, { pos: [sx * 15.2, 1.05, sz * 10.2], segments: 10 }));
    }
  }
  // side + rear cross braces at mid height
  for (const sx of [-1, 1]) {
    g.add(box(0.9, 1.1, 20.4, mats.darkSteel, { pos: [sx * 15.2, 12, 0] }));
  }
  g.add(box(30.4, 1.1, 0.9, mats.darkSteel, { pos: [0, 12, -10.2] }));

  // lower shelf / rail at y ≈ 7 (plank + front lip)
  g.add(box(30, 0.55, 17, mats.polymerDark, { pos: [0, 7, 0] }));
  g.add(box(30, 0.9, 0.5, mats.darkSteel, { pos: [0, 7.3, 8.5] }));
  // folded spare cable coil resting on the lower shelf
  g.add(
    tube(
      [
        [-9, 7.6, 3.5],
        [-9.5, 7.9, 5.5],
        [-7.5, 8.0, 6.5],
        [-6.5, 7.7, 4.8],
        [-7.8, 7.6, 3.8],
      ],
      0.32,
      mats.wireBlack,
    ),
  );

  // power strip under the rear edge of the top
  g.add(rbox(13, 1.1, 2.4, mats.plasticWhite, 0.25, { pos: [0, 21.2, -10.2] }));
  for (let i = 0; i < 4; i++) {
    g.add(box(1.5, 0.35, 1.4, mats.headerBlack, { pos: [-4.5 + i * 3, 20.6, -10.2] }));
  }
  g.add(box(1.1, 0.5, 0.8, mats.ledGreen, { pos: [5.9, 21.2, -10.2] }));
  // strip mains cable dropping to the floor behind the desk
  g.add(
    tube(
      [
        [6.4, 21.2, -10.6],
        [7.5, 14, -11.4],
        [7.2, 6, -11.8],
        [9, 0.4, -11.5],
      ],
      0.3,
      mats.wireBlack,
    ),
  );
}

// ---------------------------------------------------------------- 7" monitor (rpi5 + jetson)

const MONITOR_W = 16.2;
const MONITOR_H = 9.1;

/** 7" HDMI preview monitor on a small stand at the rear of the desk top. */
function buildMonitor7(g: THREE.Group, mats: MaterialLib): THREE.Mesh {
  // stand: weighted base + tilted neck + rear bracket
  g.add(rbox(12, 0.85, 7.5, mats.darkSteel, 0.3, { pos: [0, 24.55, -5.2] }));
  g.add(box(10.5, 0.18, 6, mats.rubber, { pos: [0, 24.2, -5.2] }));
  const neck = box(1.8, 5.2, 1.1, mats.blackAnodized, { pos: [0, 27.2, -7.1] });
  neck.rotation.x = 0.32;
  g.add(neck);
  g.add(box(5.5, 3.2, 0.5, mats.darkSteel, { pos: [0, 29.6, -6.9] }));

  // monitor assembly, tilted slightly back, facing +Z
  const asm = new THREE.Group();
  asm.position.set(0, 32.8, -5.8);
  asm.rotation.x = -0.12;
  asm.add(rbox(18.2, 11.4, 1.2, mats.blackAnodized, 0.25, { pos: [0, 0, 0] }));
  asm.add(box(17.4, 10.6, 0.15, mats.polymerDark, { pos: [0, 0, 0.62] })); // bezel face
  const screen = feedScreen(MONITOR_W, MONITOR_H);
  screen.position.set(0, 0.35, 0.72);
  asm.add(screen);
  // power LED + tiny brand decal on the bottom bezel
  asm.add(box(0.45, 0.28, 0.1, mats.ledGreen, { pos: [7.6, -4.9, 0.72] }));
  asm.add(
    labelPlane('7" HDMI PREVIEW', {
      width: 4.2,
      height: 0.55,
      pos: [-4.5, -4.9, 0.74],
      color: '#8d99a6',
      fontSize: 58,
    }),
  );
  g.add(asm);

  // short HDMI/power cable stub hanging from the monitor rear to the desk top
  g.add(
    tube(
      [
        [3.5, 30.5, -6.9],
        [4.5, 27.5, -7.6],
        [4.2, 24.8, -6.2],
        [3.2, 24.4, -4.2],
      ],
      0.22,
      mats.wireBlack,
    ),
  );
  return screen;
}

// ---------------------------------------------------------------- laptop

/** Canvas keyboard + trackpad texture drawn for the laptop deck. */
function keyboardMaterial(): THREE.MeshStandardMaterial {
  const texW = 1024;
  const texH = 680;
  const canvas = document.createElement('canvas');
  canvas.width = texW;
  canvas.height = texH;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#23262b';
    ctx.fillRect(0, 0, texW, texH);
    // key wells
    const rows = 5;
    const cols = 14;
    const kx = 36;
    const ky = 30;
    const kw = (texW - kx * 2) / cols;
    const kh = 62;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = kx + c * kw + 3;
        const y = ky + r * (kh + 12);
        ctx.fillStyle = '#101216';
        ctx.beginPath();
        ctx.roundRect(x, y, kw - 6, kh, 8);
        ctx.fill();
        ctx.fillStyle = 'rgba(200,210,220,0.16)';
        ctx.beginPath();
        ctx.roundRect(x + 3, y + 3, kw - 12, 10, 5);
        ctx.fill();
      }
    }
    // space bar row
    ctx.fillStyle = '#101216';
    ctx.beginPath();
    ctx.roundRect(kx + kw * 3.5, ky + rows * (kh + 12) + 4, kw * 5.5, kh - 6, 8);
    ctx.fill();
    // trackpad outline (lower centre)
    ctx.strokeStyle = 'rgba(190,200,212,0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(texW / 2 - 210, texH - 168, 420, 132, 16);
    ctx.stroke();
    ctx.fillStyle = '#2b2f35';
    ctx.beginPath();
    ctx.roundRect(texW / 2 - 206, texH - 164, 412, 124, 14);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.25 });
  m.userData.ownMaterial = true;
  return m;
}

function buildLaptop(g: THREE.Group, mats: MaterialLib): THREE.Mesh {
  // base chassis ≈ 31 × 1.6 × 21 centred (0, 25.2, 2.5)
  g.add(rbox(31, 1.6, 21, mats.gunmetal, 0.45, { pos: [0, 25.2, 2.5] }));
  g.add(box(30.2, 0.18, 20.2, mats.blackAnodized, { pos: [0, 24.48, 2.5] })); // underside plate
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(cyl(0.7, 0.8, 0.35, mats.rubber, { pos: [sx * 13, 24.15, 2.5 + sz * 8.5], segments: 12 }));
    }
  }

  // keyboard deck: canvas-textured plane lying on the base top (own material)
  const deckMat = keyboardMaterial();
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(28.5, 18.5), deckMat);
  deck.userData.ownMaterial = true;
  deck.rotation.x = -Math.PI / 2;
  deck.position.set(0, 26.03, 2.2);
  g.add(deck);
  // physical trackpad glass inset matching the drawn outline
  g.add(box(10.5, 0.1, 6.2, mats.blackAnodized, { pos: [0, 26.06, 9.3] }));

  // power button + speaker grilles on the deck
  g.add(cyl(0.55, 0.55, 0.18, mats.chipSilver, { pos: [13.2, 26.06, -5.9], rot: [0, 0, 0], segments: 16 }));
  g.add(box(0.5, 0.12, 0.5, mats.ledGreen, { pos: [13.2, 26.1, -5.9] }));
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      g.add(box(1.8, 0.08, 0.22, mats.rubber, { pos: [sx * 13.8, 26.04, -3.5 + i * 1.5] }));
    }
  }

  // side ports: USB-A / HDMI / USB-C cut-outs (dark insets + silver tongues)
  g.add(box(0.15, 0.7, 2.2, mats.chipSilver, { pos: [-15.52, 25.1, 4.5] }));
  g.add(box(0.15, 0.45, 1.6, mats.chipSilver, { pos: [-15.52, 25.1, -2.5] }));
  g.add(box(0.15, 0.5, 1.1, mats.chipSilver, { pos: [15.52, 25.1, 1.5] }));
  g.add(box(0.15, 0.35, 0.9, mats.blackAnodized, { pos: [15.52, 25.1, -3.5] }));

  // hinge barrel along X at the rear
  g.add(cyl(0.62, 0.62, 27, mats.darkSteel, { pos: [0, 26.1, -7.9], rot: [0, 0, Math.PI / 2], segments: 20 }));
  for (const sx of [-1, 1]) {
    g.add(cyl(0.78, 0.78, 1.6, mats.blackAnodized, { pos: [sx * 13.2, 26.1, -7.9], rot: [0, 0, Math.PI / 2], segments: 16 }));
  }

  // screen lid assembly: centre ≈ (0, 34.6, −7.2), tilted back −0.20 rad
  const asm = new THREE.Group();
  asm.position.set(0, 34.6, -7.2);
  asm.rotation.x = -0.2;
  asm.add(rbox(30.5, 19.0, 0.7, mats.gunmetal, 0.3, { pos: [0, 0, 0] }));
  asm.add(rbox(29.4, 17.2, 0.3, mats.blackAnodized, 0.15, { pos: [0, 0.15, 0.5] })); // bezel plate
  const screen = feedScreen(28.4, 15.8);
  screen.position.set(0, 0.35, 0.68); // ≈0.33 in front of the bezel face, follows the lid tilt
  asm.add(screen);
  // webcam + status LED in the top bezel
  asm.add(cyl(0.32, 0.32, 0.14, mats.lensGlass, { pos: [0, 8.55, 0.68], rot: [Math.PI / 2, 0, 0], segments: 14 }));
  asm.add(box(0.4, 0.22, 0.08, mats.ledGreen, { pos: [0.85, 8.55, 0.68] }));
  // brand decal on the bottom bezel
  asm.add(
    labelPlane('TURRET VISION HOST', {
      width: 8,
      height: 0.75,
      pos: [0, -8.35, 0.68],
      color: '#aeb9c4',
      fontSize: 66,
      weight: 700,
    }),
  );
  g.add(asm);

  // charger cable stub leaving the left side toward the desk rear
  g.add(
    tube(
      [
        [-15.6, 25.1, -4.5],
        [-17.5, 24.8, -7],
        [-16.5, 24.4, -10],
        [-13, 24.3, -10.5],
      ],
      0.28,
      mats.wireBlack,
    ),
  );
  return screen;
}

// ---------------------------------------------------------------- Raspberry Pi 5

function buildRpiBoard(g: THREE.Group, mats: MaterialLib): void {
  const b = new THREE.Group();
  b.position.set(0, 24.16, 3.5); // desk-local: front-centre of the desk top

  // feet + green PCB ≈ 8.6 × 5.6
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.add(cyl(0.42, 0.48, 0.35, mats.rubber, { pos: [sx * 3.7, 0.18, sz * 2.3], segments: 12 }));
    }
  }
  b.add(box(8.6, 0.18, 5.6, mats.pcbGreen, { pos: [0, 0.45, 0] }));

  // Broadcom SoC (silver) under the active cooler
  b.add(box(2.3, 0.3, 2.3, mats.brushedAlu, { pos: [-0.6, 0.7, -0.4] }));
  // active cooler: black housing + fan (hub + 7 blades) + label
  b.add(rbox(3.3, 1.25, 3.1, mats.blackAnodized, 0.3, { pos: [-0.6, 1.25, -0.4] }));
  b.add(cyl(0.52, 0.52, 0.35, mats.polymerDark, { pos: [-0.6, 1.98, -0.4], segments: 18 }));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const blade = box(1.15, 0.14, 0.62, mats.polymerGray, {
      pos: [-0.6 + Math.cos(a) * 0.95, 1.95, -0.4 + Math.sin(a) * 0.95],
    });
    blade.rotation.y = -a;
    blade.rotation.z = 0.45;
    b.add(blade);
  }
  const coolerLabel = labelPlane('Raspberry Pi 5', {
    width: 2.4,
    height: 0.65,
    pos: [-0.6, 2.17, -0.4],
    rot: [-Math.PI / 2, 0, 0],
    color: '#e8edf2',
    fontSize: 84,
    weight: 800,
  });
  b.add(coolerLabel);

  // LPDDR4 memory chip + PMIC + small parts
  b.add(box(1.9, 0.22, 1.7, mats.chipBlack, { pos: [2.2, 0.65, -1.5] }));
  b.add(box(1.1, 0.22, 1.1, mats.chipBlack, { pos: [2.3, 0.65, 0.6] }));
  b.add(box(0.9, 0.25, 0.9, mats.chipBlack, { pos: [-2.8, 0.65, 1.4] }));
  for (let i = 0; i < 5; i++) {
    b.add(box(0.45, 0.2, 0.28, i % 2 ? mats.ceramic : mats.chipBlack, { pos: [-3.4 + i * 0.9, 0.62, 2.1] }));
  }

  // 40-pin GPIO header along the rear edge (black block + gold pins)
  b.add(box(7.6, 0.5, 0.85, mats.headerBlack, { pos: [0, 0.8, -2.35] }));
  for (let i = 0; i < 20; i++) {
    b.add(box(0.09, 0.55, 0.09, mats.gold, { pos: [-3.6 + i * 0.38, 1.05, -2.55] }));
    b.add(box(0.09, 0.55, 0.09, mats.gold, { pos: [-3.6 + i * 0.38, 1.05, -2.15] }));
  }

  // 2× USB-A silver stacks on the right edge
  for (const dz of [-1.3, 0.6]) {
    b.add(rbox(1.5, 1.45, 1.35, mats.chipSilver, 0.12, { pos: [3.9, 1.1, dz] }));
    b.add(box(0.12, 0.5, 1.1, mats.headerBlack, { pos: [4.68, 1.35, dz] }));
    b.add(box(0.12, 0.5, 1.1, mats.headerBlack, { pos: [4.68, 0.75, dz] }));
  }
  // Ethernet jack, upper-right corner, with link LEDs
  b.add(rbox(1.9, 1.6, 1.8, mats.chipSilver, 0.1, { pos: [3.5, 1.15, -1.9] }));
  b.add(box(0.14, 1.15, 1.45, mats.headerBlack, { pos: [4.48, 1.1, -1.9] }));
  b.add(box(0.1, 0.3, 0.4, mats.ledGreen, { pos: [4.52, 1.75, -1.25] }));
  b.add(box(0.1, 0.3, 0.4, mats.ledAmber, { pos: [4.52, 1.75, -2.55] }));

  // 2× micro-HDMI + USB-C power along the front edge
  for (const dx of [-0.7, 0.7]) {
    b.add(box(1.15, 0.42, 0.4, mats.chipSilver, { pos: [dx, 0.62, 2.82] }));
    b.add(box(0.85, 0.2, 0.1, mats.headerBlack, { pos: [dx, 0.62, 3.05] }));
  }
  b.add(rbox(0.95, 0.4, 0.45, mats.chipSilver, 0.12, { pos: [-2.6, 0.62, 2.82] }));
  b.add(box(0.6, 0.18, 0.1, mats.headerBlack, { pos: [-2.6, 0.62, 3.06] }));
  // PoE / fan connector dots + ACT/PWR LEDs
  b.add(box(1.4, 0.3, 0.5, mats.headerBlack, { pos: [-3.3, 0.65, -0.8] }));
  b.add(box(0.3, 0.14, 0.2, mats.ledGreen, { pos: [-3.9, 0.6, 2.2] }));
  b.add(box(0.3, 0.14, 0.2, mats.ledRed, { pos: [-3.45, 0.6, 2.2] }));

  // silkscreen (flat decals on the PCB top)
  b.add(
    labelPlane('Raspberry Pi 5', {
      width: 3.2,
      height: 0.7,
      pos: [1.6, 0.56, 1.9],
      rot: [-Math.PI / 2, 0, 0],
      color: '#ffffff',
      fontSize: 96,
      weight: 800,
    }),
  );
  b.add(
    labelPlane('8GB', {
      width: 1.2,
      height: 0.5,
      pos: [3.4, 0.56, 1.9],
      rot: [-Math.PI / 2, 0, 0],
      color: '#bfe3c8',
      font: 'mono',
      fontSize: 110,
      weight: 800,
    }),
  );

  // short power cable stub with USB-C connector near the board front
  b.add(
    tube(
      [
        [-2.6, 0.65, 3.1],
        [-3.1, 0.45, 4.6],
        [-2.2, 0.3, 6.2],
        [-0.8, 0.3, 6.8],
      ],
      0.2,
      mats.wireBlack,
    ),
  );
  b.add(box(0.85, 0.35, 1.15, mats.blackAnodized, { pos: [-0.55, 0.35, 6.9] }));
  b.add(box(0.6, 0.16, 0.5, mats.chipSilver, { pos: [-1.05, 0.42, 6.35] }));

  g.add(b);
}

// ---------------------------------------------------------------- Jetson Orin Nano

function buildJetsonBoard(g: THREE.Group, mats: MaterialLib): void {
  const b = new THREE.Group();
  b.position.set(0, 24.16, 3.2); // desk-local front-centre

  // brass standoffs + carrier PCB ≈ 10.0 × 7.4
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.add(cyl(0.22, 0.22, 0.55, mats.brass, { pos: [sx * 4.4, 0.28, sz * 3.1], segments: 12 }));
    }
  }
  b.add(box(10.0, 0.18, 7.4, mats.pcbGreen, { pos: [0, 0.62, 0] }));

  // finned heatsink block (≈6×6×2.4 incl. fan stack) over the Orin module
  b.add(box(6.2, 0.5, 6.2, mats.gunmetal, { pos: [-1.2, 0.95, -0.3] })); // base plate
  for (let i = 0; i < 7; i++) {
    b.add(box(0.22, 1.5, 5.8, mats.darkSteel, { pos: [-3.9 + i * 0.9, 1.85, -0.3] })); // fins
  }
  b.add(box(6.2, 0.28, 0.3, mats.gunmetal, { pos: [-1.2, 2.55, -3.1] }));
  b.add(box(6.2, 0.28, 0.3, mats.gunmetal, { pos: [-1.2, 2.55, 2.5] }));
  // 40 mm fan on top of the heatsink: housing + hub + 9 blades + label
  b.add(rbox(4.3, 0.95, 4.3, mats.blackAnodized, 0.35, { pos: [-1.2, 3.05, -0.3] }));
  b.add(cyl(1.0, 1.0, 0.55, mats.polymerDark, { pos: [-1.2, 3.55, -0.3], segments: 24 }));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const blade = box(1.5, 0.16, 0.75, mats.polymerGray, {
      pos: [-1.2 + Math.cos(a) * 1.25, 3.5, -0.3 + Math.sin(a) * 1.25],
    });
    blade.rotation.y = -a;
    blade.rotation.z = 0.5;
    b.add(blade);
  }
  b.add(
    labelPlane('NVIDIA Jetson Orin Nano', {
      width: 2.6,
      height: 0.6,
      pos: [-1.2, 3.85, -0.3],
      rot: [-Math.PI / 2, 0, 0],
      color: '#dfe8f2',
      fontSize: 70,
      weight: 800,
    }),
  );
  // small green status LEDs beside the module
  b.add(box(0.35, 0.16, 0.25, mats.ledGreen, { pos: [2.4, 0.8, -2.6] }));
  b.add(box(0.35, 0.16, 0.25, mats.ledBlue, { pos: [2.4, 0.8, -2.15] }));

  // M.2 slot + module along the right side
  b.add(box(0.9, 0.4, 4.4, mats.headerBlack, { pos: [3.6, 0.85, 0.9] }));
  b.add(box(0.75, 0.18, 3.6, mats.blueMetal, { pos: [3.6, 1.12, 0.9] }));
  b.add(box(0.5, 0.1, 1.2, mats.chipSilver, { pos: [3.6, 1.25, 0.4] }));

  // 40-pin GPIO header along the rear edge
  b.add(box(8.4, 0.55, 0.9, mats.headerBlack, { pos: [0, 0.95, -3.2] }));
  for (let i = 0; i < 20; i++) {
    b.add(box(0.09, 0.6, 0.09, mats.gold, { pos: [-3.95 + i * 0.42, 1.25, -3.42] }));
    b.add(box(0.09, 0.6, 0.09, mats.gold, { pos: [-3.95 + i * 0.42, 1.25, -2.98] }));
  }

  // DisplayPort + USB stacks + Ethernet along the front/right edges
  b.add(box(1.9, 0.55, 0.5, mats.chipSilver, { pos: [-2.8, 0.85, 3.72] }));
  b.add(box(1.5, 0.3, 0.1, mats.headerBlack, { pos: [-2.8, 0.85, 3.99] }));
  for (const dx of [0.6, 2.0]) {
    b.add(rbox(1.25, 1.15, 1.1, mats.chipSilver, 0.1, { pos: [dx, 1.05, 3.55] }));
    b.add(box(1.0, 0.4, 0.12, mats.headerBlack, { pos: [dx, 1.2, 4.12] }));
  }
  b.add(rbox(1.9, 1.6, 1.8, mats.chipSilver, 0.1, { pos: [4.15, 1.15, -2.2] }));
  b.add(box(0.14, 1.15, 1.45, mats.headerBlack, { pos: [5.14, 1.1, -2.2] }));

  // DC barrel jack (rear-left) + power cable stub with barrel plug
  b.add(cyl(0.62, 0.62, 1.1, mats.blackAnodized, { pos: [-4.4, 0.95, -3.2], rot: [0, 0, Math.PI / 2], segments: 18 }));
  b.add(cyl(0.3, 0.3, 0.5, mats.rubber, { pos: [-5.1, 0.95, -3.2], rot: [0, 0, Math.PI / 2], segments: 12 }));
  b.add(
    tube(
      [
        [-5.3, 0.95, -3.2],
        [-6.4, 0.6, -2.2],
        [-6.2, 0.35, -0.6],
        [-5.2, 0.3, 0.6],
      ],
      0.24,
      mats.wireBlack,
    ),
  );

  // silkscreen (flat decals)
  b.add(
    labelPlane('JETSON ORIN NANO · 8GB', {
      width: 4.4,
      height: 0.65,
      pos: [1.8, 0.73, 2.2],
      rot: [-Math.PI / 2, 0, 0],
      color: '#ffffff',
      fontSize: 80,
      weight: 800,
    }),
  );
  b.add(
    labelPlane('JETPACK 6', {
      width: 2.0,
      height: 0.5,
      pos: [1.8, 0.73, 2.95],
      rot: [-Math.PI / 2, 0, 0],
      color: '#9fe8a8',
      font: 'mono',
      fontSize: 92,
      weight: 800,
    }),
  );

  g.add(b);
}

// ---------------------------------------------------------------- public API

export function buildComputer(computerId: string, mats: MaterialLib): ComputerBuild {
  const group = new THREE.Group();
  buildDesk(group, mats);

  let screenMesh: THREE.Mesh | null = null;
  let screenWidth = 0;
  let screenHeight = 0;

  if (computerId === 'rpi5') {
    screenMesh = buildMonitor7(group, mats);
    buildRpiBoard(group, mats);
    screenWidth = MONITOR_W;
    screenHeight = MONITOR_H;
  } else if (computerId === 'jetson') {
    screenMesh = buildMonitor7(group, mats);
    buildJetsonBoard(group, mats);
    screenWidth = MONITOR_W;
    screenHeight = MONITOR_H;
  } else {
    screenMesh = buildLaptop(group, mats);
    screenWidth = 28.4;
    screenHeight = 15.8;
  }

  tag(group, 'computer');
  return { group, screenMesh, screenWidth, screenHeight };
}
