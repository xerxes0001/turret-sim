import * as THREE from 'three';
import type { MaterialLib } from '../materials';
import { addScrew, box, cyl, labelPlane, rbox, sphere, tag, torus } from './helpers';

/**
 * Controller + servo-interface boards. Units = cm.
 * Local origin = board centre; board plane is XY, front components face +Z.
 * Scene mounts the returned group at LAYOUT.controllerPos / adapterPos /
 * combinedBoardPos (all near z = 6.0 on the pedestal front).
 */

// ---------------------------------------------------------------- helpers

/** Deterministic small PRNG so SMD scatter looks placed, not random per rebuild. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Mounting plate behind the PCB + 4 brass M3 standoffs + rear bracket blocks. */
function addMount(g: THREE.Group, mats: MaterialLib, w: number, h: number): void {
  const plateW = w * 1.12;
  const plateH = h * 1.18;
  // dark carrier plate, visible as a rim around the PCB
  g.add(box(plateW, plateH, 0.28, mats.darkSteel, { pos: [0, 0, -0.95] }));
  g.add(box(plateW - 0.5, plateH - 0.5, 0.1, mats.blackAnodized, { pos: [0, 0, -0.76] }));
  // 4 brass standoffs (axis along Z) from plate toward the PCB back
  const ix = w / 2 - 0.45;
  const iy = h / 2 - 0.45;
  for (const [x, y] of [[-ix, -iy], [ix, -iy], [-ix, iy], [ix, iy]] as const) {
    g.add(cyl(0.17, 0.17, 1.15, mats.brass, { pos: [x, y, -0.42], rot: [Math.PI / 2, 0, 0], segments: 12 }));
    g.add(cyl(0.24, 0.24, 0.16, mats.brass, { pos: [x, y, -0.82], rot: [Math.PI / 2, 0, 0], segments: 12 }));
  }
  // rear bracket: two standoff blocks reaching back toward the pedestal + cross bar
  for (const sx of [-1, 1]) {
    g.add(box(1.1, Math.min(2.2, h * 0.5), 1.15, mats.darkSteel, { pos: [sx * (w / 2 - 1.1), 0, -1.68] }));
  }
  g.add(box(w * 0.62, 0.9, 0.22, mats.steel, { pos: [0, 0, -2.18] }));
  // plate corner screws (heads on the rear plate, shafts toward -Z)
  for (const [x, y] of [
    [-plateW / 2 + 0.4, -plateH / 2 + 0.4],
    [plateW / 2 - 0.4, -plateH / 2 + 0.4],
    [-plateW / 2 + 0.4, plateH / 2 - 0.4],
    [plateW / 2 - 0.4, plateH / 2 - 0.4],
  ] as const) {
    addScrew(g, x, y, -1.12, { axis: '-z', size: 0.26, headMat: mats.darkSteel });
  }
}

/** Corner mounting holes through the PCB (dark ring + brass insert look). */
function addMountingHoles(g: THREE.Group, mats: MaterialLib, w: number, h: number): void {
  const ix = w / 2 - 0.42;
  const iy = h / 2 - 0.42;
  for (const [x, y] of [[-ix, -iy], [ix, -iy], [-ix, iy], [ix, iy]] as const) {
    g.add(cyl(0.19, 0.19, 0.2, mats.brass, { pos: [x, y, 0.02], rot: [Math.PI / 2, 0, 0], segments: 14 }));
    g.add(cyl(0.11, 0.11, 0.24, mats.blackPolymer, { pos: [x, y, 0.02], rot: [Math.PI / 2, 0, 0], segments: 12 }));
  }
}

/** One row of header pins along X: black strip + individual gold pins pointing +Z. */
function headerRow(
  g: THREE.Group,
  mats: MaterialLib,
  y: number,
  length: number,
  count: number,
  zFront = 0.42,
): void {
  g.add(box(length, 0.3, 0.26, mats.headerBlack, { pos: [0, y, 0.24] }));
  const step = length / count;
  for (let i = 0; i < count; i++) {
    const x = -length / 2 + step * (i + 0.5);
    g.add(box(0.09, 0.09, zFront, mats.gold, { pos: [x, y, 0.24 + zFront / 2] }));
  }
}

/** SOIC-style chip: black body with suggested silver legs on both long sides. */
function soic(
  g: THREE.Group,
  mats: MaterialLib,
  x: number,
  y: number,
  w: number,
  h: number,
  legsPerSide = 4,
  depth = 0.22,
): void {
  g.add(rbox(w, h, depth, mats.chipBlack, 0.06, { pos: [x, y, 0.1 + depth / 2] }));
  for (const sx of [-1, 1]) {
    for (let i = 0; i < legsPerSide; i++) {
      const ly = y - h / 2 + (h / (legsPerSide + 1)) * (i + 1) - h / 2 + h / 2;
      g.add(box(0.16, 0.1, 0.1, mats.chipSilver, { pos: [x + sx * (w / 2 + 0.06), ly, 0.14] }));
    }
  }
  // pin-1 dot
  g.add(cyl(0.09, 0.09, 0.05, mats.plasticWhite, {
    pos: [x - w / 2 + 0.22, y + h / 2 - 0.22, 0.1 + depth + 0.01],
    rot: [Math.PI / 2, 0, 0],
    segments: 10,
  }));
}

/** Electrolytic capacitor standing off the board on +Z (can body + silver top). */
function electrolytic(
  g: THREE.Group,
  mats: MaterialLib,
  x: number,
  y: number,
  r: number,
  len: number,
  bodyMat?: THREE.Material,
): void {
  g.add(cyl(r, r, len, bodyMat ?? mats.blackAnodized, { pos: [x, y, 0.08 + len / 2], rot: [Math.PI / 2, 0, 0], segments: 20 }));
  g.add(cyl(r * 0.92, r * 0.92, 0.08, mats.chipSilver, { pos: [x, y, 0.08 + len + 0.03], rot: [Math.PI / 2, 0, 0], segments: 20 }));
  // score cross on the top
  g.add(box(r * 1.3, 0.07, 0.04, mats.darkSteel, { pos: [x, y, 0.08 + len + 0.08] }));
}

/** Small SMD resistor/capacitor scatter (deterministic). */
function smdScatter(
  g: THREE.Group,
  mats: MaterialLib,
  seed: number,
  count: number,
  xRange: [number, number],
  yRange: [number, number],
  z = 0.16,
): void {
  const rnd = seeded(seed);
  for (let i = 0; i < count; i++) {
    const x = xRange[0] + rnd() * (xRange[1] - xRange[0]);
    const y = yRange[0] + rnd() * (yRange[1] - yRange[0]);
    const rot = (Math.floor(rnd() * 4) * Math.PI) / 4;
    const mat = rnd() > 0.45 ? mats.ceramic : mats.chipBlack;
    g.add(box(0.34, 0.18, 0.14, mat, { pos: [x, y, z], rot: [0, 0, rot] }));
  }
}

/** Gold meander (PCB trace) antenna: zig-zag thin gold segments on the board surface. */
function meanderAntenna(g: THREE.Group, mats: MaterialLib, cx: number, cy: number, wdt: number, hgt = 0.55): void {
  const segs = 5;
  const step = wdt / segs;
  for (let i = 0; i < segs; i++) {
    const x0 = cx - wdt / 2 + step * i;
    const yEdge = i % 2 === 0 ? cy + hgt / 2 : cy - hgt / 2;
    // horizontal run
    g.add(box(step, 0.09, 0.05, mats.gold, { pos: [x0 + step / 2, yEdge, 0.11] }));
    // vertical connector to the next run (except after last)
    if (i < segs - 1) {
      const yNext = (i + 1) % 2 === 0 ? cy + hgt / 2 : cy - hgt / 2;
      g.add(box(0.09, Math.abs(yNext - yEdge), 0.05, mats.gold, {
        pos: [x0 + step, (yEdge + yNext) / 2, 0.11],
      }));
    }
  }
  // feed stub joining the antenna block to the RF shield area
  g.add(box(0.1, hgt * 0.8, 0.05, mats.gold, { pos: [cx - wdt / 2, cy, 0.11] }));
}

/** White 3-pin JST-style bus socket (housing + dark mouth + 3 gold pins). */
function busSocket(
  g: THREE.Group,
  mats: MaterialLib,
  x: number,
  y: number,
  rotZ = 0,
): void {
  const s = new THREE.Group();
  s.position.set(x, y, 0.4);
  s.rotation.z = rotZ;
  s.add(box(0.95, 0.6, 0.62, mats.plasticWhite, { pos: [0, 0, 0] }));
  s.add(box(0.78, 0.42, 0.1, mats.headerBlack, { pos: [0, 0, 0.32] }));
  for (let i = -1; i <= 1; i++) {
    s.add(box(0.11, 0.11, 0.16, mats.gold, { pos: [i * 0.26, 0, 0.4] }));
  }
  // locking latch nub on top
  s.add(box(0.4, 0.12, 0.3, mats.plasticWhite, { pos: [0, 0.36, 0.05] }));
  g.add(s);
}

/** Green 2-pin screw terminal block with two silver screw heads on the front. */
function screwTerminal(g: THREE.Group, mats: MaterialLib, x: number, y: number, z = 0.5): void {
  g.add(rbox(1.5, 1.0, 0.85, mats.tealPolymer, 0.08, { pos: [x, y, z] }));
  g.add(box(1.3, 0.8, 0.08, mats.wireGreen, { pos: [x, y, z + 0.44] }));
  for (const dx of [-0.38, 0.38]) {
    g.add(cyl(0.2, 0.2, 0.14, mats.chipSilver, { pos: [x + dx, y, z + 0.5], rot: [Math.PI / 2, 0, 0], segments: 14 }));
    g.add(box(0.3, 0.07, 0.05, mats.darkSteel, { pos: [x + dx, y, z + 0.58] }));
  }
}

/** Tiny board LED (lens box) with optional silkscreen label under it. */
function boardLed(
  g: THREE.Group,
  mats: MaterialLib,
  x: number,
  y: number,
  mat: THREE.Material,
): void {
  g.add(rbox(0.3, 0.17, 0.14, mat, 0.04, { pos: [x, y, 0.18] }));
}

// ---------------------------------------------------------------- controller

function buildEsp32(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();
  const W = 5.6;
  const H = 3.0;
  addMount(g, mats, W, H);

  // black DevKit PCB
  g.add(box(W, H, 0.16, mats.pcbBlack, { pos: [0, 0, 0] }));
  addMountingHoles(g, mats, W, H);

  // ESP-WROOM-32 silver RF shield, upper-left/centre (kept clear of the header rows)
  g.add(rbox(1.9, 1.5, 0.3, mats.chipSilver, 0.08, { pos: [-1.15, 0.15, 0.23] }));
  g.add(box(1.7, 1.3, 0.03, mats.brushedAlu, { pos: [-1.15, 0.15, 0.39] }));
  g.add(
    labelPlane('ESP-WROOM-32', {
      width: 1.65,
      height: 0.34,
      pos: [-1.15, 0.34, 0.42],
      color: '#2b2f36',
      font: 'mono',
      fontSize: 60,
    }),
  );
  g.add(
    labelPlane('ESP32 · 2.4GHz', {
      width: 1.4,
      height: 0.28,
      pos: [-1.15, -0.04, 0.42],
      color: '#4a5058',
      fontSize: 56,
    }),
  );
  // under-shield hint of the module can edge
  g.add(box(2.05, 1.65, 0.08, mats.darkSteel, { pos: [-1.15, 0.15, 0.1] }));

  // gold meander antenna in the top margin, above the header row, extending to the top edge
  meanderAntenna(g, mats, -1.4, 1.32, 1.9, 0.24);
  g.add(box(1.4, 0.22, 0.05, mats.gold, { pos: [1.7, 1.32, 0.11] })); // ground pour strip

  // micro-USB port at the bottom edge, centre (silver shell overhangs the edge slightly)
  g.add(rbox(1.05, 0.5, 0.5, mats.chipSilver, 0.08, { pos: [0, -1.42, 0.32] }));
  g.add(box(0.8, 0.26, 0.08, mats.headerBlack, { pos: [0, -1.42, 0.58] }));
  g.add(box(0.55, 0.12, 0.06, mats.chipSilver, { pos: [0, -1.42, 0.62] }));

  // EN / BOOT tactile buttons flanking the USB port, in the same bottom-edge band
  for (const sx of [-1, 1]) {
    g.add(box(0.55, 0.42, 0.22, mats.chipBlack, { pos: [sx * 1.15, -1.42, 0.2] }));
    g.add(cyl(0.13, 0.13, 0.16, mats.chipSilver, { pos: [sx * 1.15, -1.42, 0.34], rot: [Math.PI / 2, 0, 0], segments: 12 }));
  }

  // AMS1117 regulator (black tab + silver tab) lower-right
  g.add(box(0.62, 0.85, 0.24, mats.chipBlack, { pos: [1.95, -0.45, 0.2] }));
  g.add(box(0.5, 0.3, 0.06, mats.chipSilver, { pos: [1.95, -0.08, 0.24] }));
  // CP2102 USB bridge chip upper-right
  g.add(rbox(0.95, 0.95, 0.2, mats.chipBlack, 0.05, { pos: [1.75, 0.4, 0.18] }));
  g.add(cyl(0.08, 0.08, 0.04, mats.plasticWhite, { pos: [1.45, 0.7, 0.29], rot: [Math.PI / 2, 0, 0], segments: 8 }));
  // crystal can + ferrite / decoupling
  g.add(rbox(0.85, 0.5, 0.16, mats.chipSilver, 0.12, { pos: [0.55, -0.55, 0.16] }));
  g.add(cyl(0.22, 0.22, 0.4, mats.blackAnodized, { pos: [0.85, 0.55, 0.28], rot: [Math.PI / 2, 0, 0], segments: 14 }));
  g.add(cyl(0.17, 0.17, 0.3, mats.blueMetal, { pos: [2.35, 0.15, 0.23], rot: [Math.PI / 2, 0, 0], segments: 14 }));

  // SMD scatter in the gaps
  smdScatter(g, mats, 12345, 9, [-2.4, 2.4], [-0.8, 0.8]);

  // status LEDs (red power, blue on the off-board edge band; off LED at far left)
  boardLed(g, mats, 2.45, -1.42, mats.ledRed);
  boardLed(g, mats, 2.45, -1.13, mats.ledBlue);
  g.add(box(0.3, 0.17, 0.14, mats.ledOff, { pos: [-2.35, -1.42, 0.18] }));

  // 2 rows of 15 header pins along the long (horizontal) edges, just inboard
  // of the edge band so the antenna (top) and USB/buttons (bottom) stay clear
  headerRow(g, mats, 1.05, 5.2, 15);
  headerRow(g, mats, -1.05, 5.2, 15);
  // pin-1 markers
  g.add(box(0.22, 0.22, 0.04, mats.plasticWhite, { pos: [-2.45, 1.05, 0.12] }));
  g.add(box(0.22, 0.22, 0.04, mats.plasticWhite, { pos: [2.45, -1.05, 0.12] }));

  // silkscreen
  g.add(
    labelPlane('ESP32 DevKitC V4', {
      width: 2.6,
      height: 0.42,
      pos: [-0.35, -0.72, 0.1],
      color: '#e8edf2',
      fontSize: 72,
    }),
  );
  g.add(
    labelPlane('3V3  EN  BOOT  GND', {
      width: 1.8,
      height: 0.3,
      pos: [0.0, -0.18, 0.1],
      color: '#b9c4d0',
      font: 'mono',
      fontSize: 52,
    }),
  );
  return g;
}

function buildNano(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();
  const W = 4.5;
  const H = 1.9;
  addMount(g, mats, W, H);

  g.add(box(W, H, 0.16, mats.pcbBlue, { pos: [0, 0, 0] }));
  addMountingHoles(g, mats, W, H);

  // ATmega328P DIP-style chip near centre (long axis along X)
  g.add(rbox(1.25, 0.5, 0.24, mats.chipBlack, 0.06, { pos: [0.45, -0.05, 0.2] }));
  for (let i = 0; i < 5; i++) {
    const lx = -0.05 + i * 0.26;
    g.add(box(0.09, 0.1, 0.1, mats.chipSilver, { pos: [lx, 0.26, 0.14] }));
    g.add(box(0.09, 0.1, 0.1, mats.chipSilver, { pos: [lx, -0.36, 0.14] }));
  }
  g.add(cyl(0.07, 0.07, 0.04, mats.plasticWhite, { pos: [-0.05, 0.08, 0.33], rot: [Math.PI / 2, 0, 0], segments: 8 }));
  g.add(
    labelPlane('ATMEGA328P', {
      width: 1.05,
      height: 0.26,
      pos: [0.5, -0.05, 0.34],
      color: '#c8ccd2',
      font: 'mono',
      fontSize: 54,
    }),
  );

  // silver crystal oval (flattened sphere) left of the MCU
  const xtal = sphere(0.32, mats.chipSilver, { pos: [-0.85, -0.05, 0.2] });
  xtal.scale.set(1.35, 0.85, 0.55);
  g.add(xtal);

  // mini-USB at the left end
  g.add(rbox(0.5, 0.72, 0.42, mats.chipSilver, 0.1, { pos: [-1.95, 0, 0.28] }));
  g.add(box(0.08, 0.45, 0.24, mats.headerBlack, { pos: [-2.2, 0, 0.28] }));

  // reset button near the USB end
  g.add(box(0.42, 0.42, 0.2, mats.chipBlack, { pos: [-1.45, 0.45, 0.18] }));
  g.add(cyl(0.11, 0.11, 0.14, mats.chipBlack, { pos: [-1.45, 0.45, 0.32], rot: [Math.PI / 2, 0, 0], segments: 10 }));

  // voltage regulator + filter caps on the right half
  g.add(box(0.5, 0.6, 0.2, mats.chipBlack, { pos: [1.7, 0.35, 0.18] }));
  g.add(box(0.4, 0.24, 0.05, mats.chipSilver, { pos: [1.7, 0.55, 0.2] }));
  g.add(cyl(0.16, 0.16, 0.34, mats.blackAnodized, { pos: [1.35, -0.5, 0.25], rot: [Math.PI / 2, 0, 0], segments: 12 }));
  g.add(cyl(0.16, 0.16, 0.34, mats.blueMetal, { pos: [1.75, -0.5, 0.25], rot: [Math.PI / 2, 0, 0], segments: 12 }));

  // 4 status LEDs just inboard of the lower header row: TX / RX / PWR / L
  const ledMats: THREE.Material[] = [mats.ledAmber, mats.ledAmber, mats.ledGreen, mats.ledBlue];
  ledMats.forEach((m, i) => boardLed(g, mats, -1.3 + i * 0.55, -0.45, m));

  smdScatter(g, mats, 777, 6, [-1.6, 2.0], [-0.55, 0.55]);

  // 2 rows of 15 pins along the long edges (shorter than ESP32's)
  headerRow(g, mats, 0.78, 4.1, 15, 0.34);
  headerRow(g, mats, -0.78, 4.1, 15, 0.34);

  g.add(
    labelPlane('ARDUINO NANO V3', {
      width: 2.1,
      height: 0.34,
      pos: [0.35, 0.48, 0.1],
      color: '#f2f5f9',
      fontSize: 66,
    }),
  );
  return g;
}

// ---------------------------------------------------------------- servo interface

function buildAdapter(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();
  const W = 6.4;
  const H = 3.4;
  addMount(g, mats, W, H);

  g.add(box(W, H, 0.16, mats.pcbTeal, { pos: [0, 0, 0] }));
  // subtle ground-pour patches
  g.add(box(2.2, 1.1, 0.03, mats.copper, { pos: [-2.0, -0.9, 0.1] }));
  addMountingHoles(g, mats, W, H);

  // USB-C port, bottom edge centre-left
  g.add(rbox(0.95, 0.38, 0.42, mats.chipSilver, 0.1, { pos: [-1.7, -1.45, 0.3] }));
  g.add(box(0.65, 0.18, 0.08, mats.headerBlack, { pos: [-1.7, -1.45, 0.52] }));

  // bridge IC + half-duplex transceiver + level shifter (SOICs with legs)
  soic(g, mats, -0.9, -0.55, 1.05, 1.5, 4);
  soic(g, mats, 0.75, 0.55, 0.95, 1.35, 4);
  soic(g, mats, 1.9, -0.65, 0.8, 1.1, 3);
  // direction transistor (SOT-23-ish block)
  g.add(box(0.55, 0.4, 0.2, mats.chipBlack, { pos: [0.1, 0.9, 0.18] }));
  for (const dx of [-0.2, 0, 0.2]) {
    g.add(box(0.1, 0.16, 0.08, mats.chipSilver, { pos: [0.1 + dx, 0.66, 0.12] }));
  }

  // large electrolytic bulk capacitor (power input bulk storage)
  electrolytic(g, mats, -2.45, 0.75, 0.36, 1.05, mats.blueMetal);
  electrolytic(g, mats, -1.55, 1.05, 0.26, 0.75, mats.blackAnodized);

  // 2-pin screw terminal: servo power in (top-left)
  screwTerminal(g, mats, -2.35, -0.85, 0.55);
  g.add(
    labelPlane('6–12V IN  + −', {
      width: 1.7,
      height: 0.32,
      pos: [-2.35, -1.52, 0.12],
      color: '#d9f2e2',
      font: 'mono',
      fontSize: 54,
    }),
  );

  // two white 3-pin bus sockets: top edge (PAN) + right edge (TILT)
  busSocket(g, mats, 0.9, 1.35);
  busSocket(g, mats, 2.85, 0.65, -Math.PI / 2);
  g.add(
    labelPlane('BUS 1 · PAN', {
      width: 1.7,
      height: 0.32,
      pos: [0.9, 0.92, 0.12],
      color: '#e8edf2',
      fontSize: 58,
    }),
  );
  g.add(
    labelPlane('BUS 2 · TILT', {
      width: 1.7,
      height: 0.32,
      pos: [2.32, 0.65, 0.12],
      rot: [0, 0, -Math.PI / 2],
      color: '#e8edf2',
      fontSize: 58,
    }),
  );

  // 3-pin logic-voltage jumper header (pins + shunt cap)
  for (let i = 0; i < 3; i++) {
    g.add(box(0.1, 0.1, 0.5, mats.gold, { pos: [2.0 + i * 0.3, -1.45, 0.33] }));
  }
  g.add(box(0.65, 0.42, 0.22, mats.orangePolymer, { pos: [2.3, -1.45, 0.36] }));
  g.add(box(1.1, 0.3, 0.22, mats.headerBlack, { pos: [2.3, -1.45, 0.18] }));

  // PWR (green) + BUS (amber) LEDs
  boardLed(g, mats, -2.85, -0.15, mats.ledGreen);
  boardLed(g, mats, -2.85, -0.5, mats.ledAmber);

  smdScatter(g, mats, 4242, 8, [-2.8, 2.8], [-1.1, 1.1]);

  // pin labels + board title
  g.add(
    labelPlane('GND  VCC  TX  RX', {
      width: 2.2,
      height: 0.3,
      pos: [-0.4, -1.28, 0.12],
      color: '#b9e4d4',
      font: 'mono',
      fontSize: 52,
    }),
  );
  g.add(
    labelPlane('BUS SERVO ADAPTER', {
      width: 3.0,
      height: 0.44,
      pos: [-1.3, 1.38, 0.12],
      color: '#ffffff',
      fontSize: 68,
    }),
  );
  g.add(
    labelPlane('HALF-DUPLEX · 1 Mbps', {
      width: 2.4,
      height: 0.3,
      pos: [-0.1, 1.02, 0.12],
      color: '#a8d8c8',
      font: 'mono',
      fontSize: 50,
    }),
  );
  return g;
}

function buildEsp32Adapter(mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();
  const W = 10.4;
  const H = 5.6;
  addMount(g, mats, W, H);

  // one large combined black/teal PCB (reads clearly bigger than the two separate boards)
  g.add(box(W, H, 0.18, mats.pcbBlack, { pos: [0, 0, 0] }));
  g.add(box(W - 1.6, H - 1.6, 0.03, mats.pcbTeal, { pos: [0, 0, 0.11] }));
  addMountingHoles(g, mats, W, H);

  // ESP32-WROOM-32 module, upper-left, with meander antenna to the top edge
  g.add(rbox(2.1, 2.0, 0.32, mats.chipSilver, 0.08, { pos: [-3.3, 1.3, 0.26] }));
  g.add(box(1.9, 1.8, 0.03, mats.brushedAlu, { pos: [-3.3, 1.3, 0.43] }));
  g.add(
    labelPlane('ESP-WROOM-32', {
      width: 1.8,
      height: 0.36,
      pos: [-3.3, 1.5, 0.46],
      color: '#2b2f36',
      font: 'mono',
      fontSize: 60,
    }),
  );
  meanderAntenna(g, mats, -3.4, 2.5, 2.2, 0.4);
  // module castellated edge hint along the shield base
  for (let i = 0; i < 4; i++) {
    g.add(box(0.14, 0.2, 0.1, mats.gold, { pos: [-4.0 + i * 0.45, 0.22, 0.16] }));
  }

  // USB-C port, bottom centre
  g.add(rbox(1.0, 0.4, 0.45, mats.chipSilver, 0.12, { pos: [-1.2, -2.45, 0.32] }));
  g.add(box(0.7, 0.2, 0.08, mats.headerBlack, { pos: [-1.2, -2.45, 0.55] }));
  // EN + BOOT buttons beside USB-C
  for (const dx of [-1.6, 1.6]) {
    g.add(box(0.55, 0.42, 0.22, mats.chipBlack, { pos: [-1.2 + dx, -2.3, 0.2] }));
    g.add(cyl(0.13, 0.13, 0.16, mats.chipSilver, { pos: [-1.2 + dx, -2.3, 0.34], rot: [Math.PI / 2, 0, 0], segments: 12 }));
  }

  // CH343 bridge + half-duplex transceiver + crystal
  soic(g, mats, -0.4, -1.1, 1.1, 1.5, 4);
  soic(g, mats, 1.6, 0.4, 1.0, 1.4, 4);
  soic(g, mats, -3.2, -0.9, 0.85, 1.15, 3);
  g.add(rbox(0.9, 0.55, 0.16, mats.chipSilver, 0.14, { pos: [-1.6, -0.5, 0.18] }));

  // onboard 5 A fuse: yellow SMD body with silver end caps + glass window strip
  g.add(box(1.15, 0.45, 0.28, mats.foamYellow, { pos: [2.6, -1.5, 0.24] }));
  g.add(box(0.22, 0.5, 0.3, mats.chipSilver, { pos: [1.98, -1.5, 0.24] }));
  g.add(box(0.22, 0.5, 0.3, mats.chipSilver, { pos: [3.22, -1.5, 0.24] }));
  g.add(box(0.7, 0.2, 0.32, mats.glass, { pos: [2.6, -1.5, 0.26] }));

  // bulk electrolytic + power inductor (toroid) + small caps
  electrolytic(g, mats, 3.4, 1.9, 0.42, 1.15, mats.blueMetal);
  electrolytic(g, mats, 0.9, 1.5, 0.3, 0.85, mats.blackAnodized);
  const tor = torus(0.62, 0.3, mats.copper, { pos: [-1.3, 1.0, 0.35] });
  g.add(tor);
  g.add(cyl(0.42, 0.42, 0.5, mats.chipBlack, { pos: [-1.3, 1.0, 0.3], rot: [Math.PI / 2, 0, 0], segments: 16 }));

  // screw terminal for servo power, right side below the bus sockets
  screwTerminal(g, mats, 4.15, -0.85, 0.55);
  g.add(
    labelPlane('6–12.6V IN  + −', {
      width: 1.8,
      height: 0.34,
      pos: [4.3, -1.62, 0.14],
      color: '#d9f2e2',
      font: 'mono',
      fontSize: 54,
    }),
  );

  // two white bus sockets along the right edge, labels vertical beside them
  busSocket(g, mats, 4.55, 1.5, -Math.PI / 2);
  busSocket(g, mats, 4.55, 0.35, -Math.PI / 2);
  g.add(
    labelPlane('ID1 PAN', {
      width: 1.4,
      height: 0.3,
      pos: [3.95, 1.5, 0.14],
      rot: [0, 0, Math.PI / 2],
      color: '#e8edf2',
      fontSize: 56,
    }),
  );
  g.add(
    labelPlane('ID2 TILT', {
      width: 1.4,
      height: 0.3,
      pos: [3.95, 0.35, 0.14],
      rot: [0, 0, Math.PI / 2],
      color: '#e8edf2',
      fontSize: 56,
    }),
  );

  // GPIO breakout strip along the bottom (unpopulated pads + a few gold pins)
  g.add(box(3.4, 0.3, 0.24, mats.headerBlack, { pos: [2.2, -2.45, 0.2] }));
  for (let i = 0; i < 8; i++) {
    g.add(box(0.1, 0.1, 0.4, mats.gold, { pos: [0.85 + i * 0.39, -2.45, 0.3] }));
  }

  // PWR / BUS / LINK LEDs
  boardLed(g, mats, -4.5, -2.3, mats.ledGreen);
  boardLed(g, mats, -4.05, -2.3, mats.ledAmber);
  boardLed(g, mats, -3.6, -2.3, mats.ledBlue);

  smdScatter(g, mats, 9090, 6, [-4.4, 4.2], [-2.0, 2.2]);

  // silkscreen titles + pin labels
  g.add(
    labelPlane('ESP32 BUS SERVO ADAPTER', {
      width: 4.6,
      height: 0.5,
      pos: [-0.6, 2.45, 0.14],
      color: '#ffffff',
      fontSize: 64,
    }),
  );
  g.add(
    labelPlane('50 Hz · 1 Mbps · HALF-DUPLEX', {
      width: 3.2,
      height: 0.34,
      pos: [-0.9, 2.05, 0.14],
      color: '#9fd8e8',
      font: 'mono',
      fontSize: 50,
    }),
  );
  g.add(
    labelPlane('GND VCC TX RX 5V', {
      width: 2.4,
      height: 0.3,
      pos: [2.2, -2.05, 0.14],
      color: '#b9e4d4',
      font: 'mono',
      fontSize: 52,
    }),
  );
  g.add(
    labelPlane('PWR  BUS  LINK', {
      width: 1.9,
      height: 0.28,
      pos: [-4.05, -1.95, 0.14],
      color: '#cfe0ea',
      font: 'mono',
      fontSize: 50,
    }),
  );
  return g;
}

// ---------------------------------------------------------------- public API

export function buildController(controllerId: string, mats: MaterialLib): THREE.Group {
  const inner = controllerId === 'nano' ? buildNano(mats) : buildEsp32(mats);
  return tag(inner, 'controller');
}

export function buildServoInterface(interfaceId: string, mats: MaterialLib): THREE.Group {
  const inner = interfaceId === 'esp32Adapter' ? buildEsp32Adapter(mats) : buildAdapter(mats);
  return tag(inner, 'servo-interface');
}
