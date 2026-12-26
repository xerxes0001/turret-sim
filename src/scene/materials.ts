import * as THREE from 'three';

/**
 * Shared PBR material library for the turret assembly.
 * All builders receive this object and should reuse its materials (never dispose them).
 */
export interface MaterialLib {
  // structural metals
  steel: THREE.Material;
  darkSteel: THREE.Material;
  gunmetal: THREE.Material;
  blackAnodized: THREE.Material;
  aluminum: THREE.Material;
  brushedAlu: THREE.Material;
  chrome: THREE.Material;
  brass: THREE.Material;
  copper: THREE.Material;
  gold: THREE.Material;
  castIron: THREE.Material;
  // paints / coated metals
  olivePaint: THREE.Material;
  oliveDark: THREE.Material;
  oliveMetal: THREE.Material;
  militaryGreen: THREE.Material;
  tanPaint: THREE.Material;
  redPaint: THREE.Material;
  redButton: THREE.Material;
  yellowSafety: THREE.Material;
  safetyOrange: THREE.Material;
  blueMetal: THREE.Material;
  // polymers / rubbers
  blackPolymer: THREE.Material;
  polymerDark: THREE.Material;
  polymerGray: THREE.Material;
  gripRubber: THREE.Material;
  rubber: THREE.Material;
  orangePolymer: THREE.Material;
  bluePolymer: THREE.Material;
  tealPolymer: THREE.Material;
  whitePolymer: THREE.Material;
  foamYellow: THREE.Material;
  foamOrange: THREE.Material;
  // frame / fabrication materials
  plywood: THREE.Material;
  printedPlastic: THREE.Material;
  printOrange: THREE.Material;
  // electronics
  pcbGreen: THREE.Material;
  pcbBlue: THREE.Material;
  pcbBlack: THREE.Material;
  pcbTeal: THREE.Material;
  pcbPurple: THREE.Material;
  chipBlack: THREE.Material;
  chipSilver: THREE.Material;
  headerBlack: THREE.Material;
  plasticWhite: THREE.Material;
  plasticGray: THREE.Material;
  ceramic: THREE.Material;
  ribbonCable: THREE.Material;
  lcdBacklight: THREE.Material;
  // optics / glass
  glass: THREE.Material;
  safetyGlass: THREE.Material;
  lensGlass: THREE.Material;
  lensCoated: THREE.Material;
  lensRed: THREE.Material;
  lensWhite: THREE.Material;
  lensIR: THREE.Material;
  // wiring
  wireRed: THREE.Material;
  wireBlack: THREE.Material;
  wireYellow: THREE.Material;
  wireBlue: THREE.Material;
  wireWhite: THREE.Material;
  wireGreen: THREE.Material;
  wireOrange: THREE.Material;
  wireBrown: THREE.Material;
  siliconeGray: THREE.Material;
  heatshrink: THREE.Material;
  // emissive indicators
  ledGreen: THREE.Material;
  ledRed: THREE.Material;
  ledBlue: THREE.Material;
  ledAmber: THREE.Material;
  ledOff: THREE.Material;
  screen: THREE.Material;
  // raw
  raw: Record<string, THREE.Material>;
}

function std(
  color: number,
  metalness: number,
  roughness: number,
  extra: Partial<THREE.MeshStandardMaterialParameters> = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
}

function phys(
  color: number,
  params: Partial<THREE.MeshPhysicalMaterialParameters> = {},
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 0.2, ...params });
}

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function plywoodTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#c99a5c';
    ctx.fillRect(0, 0, 512, 512);
    // layered birch grain
    for (let i = 0; i < 140; i++) {
      const y = (i / 140) * 512 + Math.sin(i * 1.7) * 2.2;
      const shade = 150 + Math.floor(40 * Math.abs(Math.sin(i * 0.63)));
      ctx.strokeStyle = `rgba(${shade},${Math.floor(shade * 0.7)},${Math.floor(shade * 0.38)},${0.12 + (i % 5) * 0.025})`;
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 512; x += 32) {
        ctx.lineTo(x, y + Math.sin(x * 0.012 + i) * 3.5);
      }
      ctx.stroke();
    }
    // knots / figure
    for (let k = 0; k < 5; k++) {
      const cx = 60 + k * 103;
      const cy = 90 + ((k * 97) % 300);
      for (let r = 4; r < 26; r += 4) {
        ctx.strokeStyle = `rgba(110,72,32,${0.18 - r * 0.004})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * 1.9, r * 0.65, 0.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  });
}

function gripTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#131416';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(70,72,78,0.55)';
    for (let y = 0; y < 128; y += 8) {
      for (let x = 0; x < 128; x += 8) {
        const ox = (Math.floor(y / 8) % 2) * 4;
        ctx.beginPath();
        ctx.arc(x + ox, y + 4, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  tex.repeat.set(3, 3);
  return tex;
}

function printedTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#30343a';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(0, y, 256, 1.6);
    }
  });
  tex.repeat.set(2, 2);
  return tex;
}

function lcdTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 64, (ctx) => {
    ctx.fillStyle = '#04140b';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#3dff8a';
    ctx.font = 'bold 34px "DejaVu Sans Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText('7.42V  0.6A', 14, 34);
  });
}

export function createMaterials(): MaterialLib {
  const plyTex = plywoodTexture();
  const gripTex = gripTexture();
  const printTex = printedTexture();

  const mats: Record<string, THREE.Material> = {
    steel: std(0xb4bcc4, 0.92, 0.3),
    darkSteel: std(0x4a5158, 0.88, 0.4),
    gunmetal: std(0x272b31, 0.86, 0.34),
    blackAnodized: std(0x111317, 0.72, 0.44),
    aluminum: std(0xd0d6dc, 0.94, 0.24),
    brushedAlu: std(0xaeb6be, 0.9, 0.42),
    chrome: std(0xeef2f5, 1.0, 0.08),
    brass: std(0xbe913f, 0.92, 0.28),
    copper: std(0xbd693f, 0.92, 0.32),
    gold: std(0xd9ae43, 0.96, 0.24),
    castIron: std(0x353a40, 0.7, 0.62),

    olivePaint: std(0x536042, 0.35, 0.55),
    oliveDark: std(0x2b3324, 0.34, 0.6),
    oliveMetal: std(0x445036, 0.6, 0.42),
    militaryGreen: std(0x394531, 0.48, 0.5),
    tanPaint: std(0xb3a078, 0.25, 0.6),
    redPaint: std(0xb32322, 0.25, 0.4),
    redButton: std(0xd12220, 0.12, 0.34),
    yellowSafety: std(0xe6b41d, 0.15, 0.48),
    safetyOrange: std(0xe4671a, 0.15, 0.46),
    blueMetal: std(0x2c5c9c, 0.6, 0.35),

    blackPolymer: std(0x17191c, 0.02, 0.62),
    polymerDark: std(0x24272c, 0.02, 0.72),
    polymerGray: std(0x555b63, 0.03, 0.66),
    gripRubber: std(0xffffff, 0.0, 0.9, { map: gripTex, bumpMap: gripTex, bumpScale: 0.35 }),
    rubber: std(0x161719, 0.0, 0.94),
    orangePolymer: std(0xe95f1a, 0.04, 0.44),
    bluePolymer: std(0x2459b4, 0.05, 0.42),
    tealPolymer: std(0x1b8fa6, 0.06, 0.42),
    whitePolymer: std(0xdfe3e6, 0.02, 0.5),
    foamYellow: std(0xefc12d, 0.0, 0.85),
    foamOrange: std(0xf0741e, 0.0, 0.82),

    plywood: std(0xffffff, 0.02, 0.74, { map: plyTex }),
    printedPlastic: std(0xffffff, 0.04, 0.78, { map: printTex, bumpMap: printTex, bumpScale: 0.12 }),
    printOrange: std(0xdb5c1c, 0.04, 0.74, { map: printTex }),

    pcbGreen: std(0x1e6e40, 0.12, 0.5),
    pcbBlue: std(0x1d4d9e, 0.12, 0.48),
    pcbBlack: std(0x14171c, 0.18, 0.46),
    pcbTeal: std(0x10606a, 0.12, 0.48),
    pcbPurple: std(0x4c2b78, 0.1, 0.5),
    chipBlack: std(0x0d0e10, 0.1, 0.42),
    chipSilver: std(0xc2c7cc, 0.88, 0.36),
    headerBlack: std(0x18191c, 0.05, 0.55),
    plasticWhite: std(0xe2e4e6, 0.02, 0.52),
    plasticGray: std(0x9aa0a6, 0.05, 0.55),
    ceramic: std(0xe9e2d2, 0.02, 0.52),
    ribbonCable: std(0x8d939a, 0.05, 0.7),
    lcdBacklight: new THREE.MeshStandardMaterial({
      map: lcdTexture(),
      emissive: 0x2bff7c,
      emissiveMap: lcdTexture(),
      emissiveIntensity: 1.1,
      roughness: 0.4,
    }),

    glass: phys(0xcfe8ff, { transmission: 0, transparent: true, opacity: 0.28, roughness: 0.06, metalness: 0.1, clearcoat: 1 }),
    safetyGlass: phys(0xd9f2ff, { transparent: true, opacity: 0.36, roughness: 0.04, metalness: 0.05, clearcoat: 1, side: THREE.DoubleSide }),
    lensGlass: phys(0x0b1a33, { metalness: 0.75, roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.94 }),
    lensCoated: phys(0x3a2f8f, { metalness: 0.8, roughness: 0.04, clearcoat: 1, iridescence: 0.8, iridescenceIOR: 1.4 }),
    lensRed: phys(0x5a0a0a, { metalness: 0.65, roughness: 0.1, clearcoat: 1, emissive: 0x330000, emissiveIntensity: 0.6 }),
    lensWhite: phys(0xdfe9f5, { metalness: 0.6, roughness: 0.08, clearcoat: 1 }),
    lensIR: phys(0x1a0b0b, { metalness: 0.7, roughness: 0.1, clearcoat: 1 }),

    wireRed: std(0xb61f1f, 0.05, 0.5),
    wireBlack: std(0x121316, 0.05, 0.55),
    wireYellow: std(0xd3a51f, 0.05, 0.5),
    wireBlue: std(0x1f5fc4, 0.05, 0.5),
    wireWhite: std(0xd8dadd, 0.03, 0.5),
    wireGreen: std(0x2e8f4e, 0.05, 0.5),
    wireOrange: std(0xd86a1c, 0.05, 0.5),
    wireBrown: std(0x6d3d1e, 0.05, 0.55),
    siliconeGray: std(0x666d75, 0.05, 0.66),
    heatshrink: std(0x111214, 0.05, 0.6),

    ledGreen: std(0x1fbf5a, 0.1, 0.3, { emissive: 0x18ff66, emissiveIntensity: 1.6 }),
    ledRed: std(0xc92020, 0.1, 0.3, { emissive: 0xff2a2a, emissiveIntensity: 1.6 }),
    ledBlue: std(0x2a7bd4, 0.1, 0.3, { emissive: 0x2a8cff, emissiveIntensity: 1.5 }),
    ledAmber: std(0xe59a1a, 0.1, 0.3, { emissive: 0xffa51f, emissiveIntensity: 1.6 }),
    ledOff: std(0x30343a, 0.2, 0.4),
    screen: std(0x070b10, 0.15, 0.25, { emissive: 0x0a1a2a, emissiveIntensity: 0.35 }),
  };

  return { ...(mats as unknown as MaterialLib), raw: mats };
}
