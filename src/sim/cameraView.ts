import { FRAME_H, FRAME_W } from './types';
import type { SimSnapshot } from './types';

/**
 * Synthetic machine-vision camera feed renderer (640×360 logical frame).
 *
 * Pure Canvas2D, no assets or network. The static workshop-range backdrop is
 * rendered once to an offscreen canvas and re-used; every frame only draws the
 * moving props, detection overlays and HUD. All animation is driven by
 * `snap.time`, so the output is deterministic for a given snapshot.
 */

const W = FRAME_W;
const H = FRAME_H;
const TAU = Math.PI * 2;
const MONO = '"DejaVu Sans Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const HORIZON = 150;

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------

function clampNum(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function rr(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

/** Signed number with a real minus sign, e.g. +42 / −18. */
function signed(v: number, digits = 0): string {
  const abs = Math.abs(v).toFixed(digits);
  const isZero = Number(abs) === 0;
  if (isZero) return `+${abs}`;
  return `${v < 0 ? '−' : '+'}${abs}`;
}

function fmtClock(seconds: number): string {
  const t = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Small deterministic PRNG (used only for the cached grain tile). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: {
    size?: number;
    weight?: number;
    fill?: string;
    align?: CanvasTextAlign;
    baseline?: CanvasTextBaseline;
    alpha?: number;
    spacing?: number;
  } = {},
): number {
  const size = opts.size ?? 10;
  ctx.save();
  ctx.font = `${opts.weight ?? 600} ${size}px ${MONO}`;
  ctx.fillStyle = opts.fill ?? '#d8eef8';
  ctx.textAlign = opts.align ?? 'left';
  ctx.textBaseline = opts.baseline ?? 'middle';
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  if (opts.spacing !== undefined && 'letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${opts.spacing}px`;
  }
  ctx.fillText(text, x, y);
  const w = ctx.measureText(text).width;
  ctx.restore();
  return w;
}

function measure(ctx: CanvasRenderingContext2D, text: string, size = 10, weight = 600): number {
  ctx.save();
  ctx.font = `${weight} ${size}px ${MONO}`;
  const w = ctx.measureText(text).width;
  ctx.restore();
  return w;
}

/** Diagonal hazard stripes clipped to a strip. */
function drawHazardStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  offset: number,
  colorA = '#ffb020',
  colorB = '#12161c',
): void {
  ctx.save();
  rr(ctx, x, y, w, h, Math.min(2, h / 2));
  ctx.clip();
  ctx.fillStyle = colorB;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = colorA;
  const step = 12;
  const off = ((offset % step) + step) % step;
  for (let sx = x - h - step + off; sx < x + w + h; sx += step) {
    ctx.beginPath();
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + h, y);
    ctx.lineTo(sx + h + step * 0.5, y);
    ctx.lineTo(sx + step * 0.5, y + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawChip(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  cy: number,
  bg: string,
  fg: string,
  h = 14,
): number {
  const w = measure(ctx, text, 10, 700) + 10;
  ctx.save();
  ctx.fillStyle = bg;
  rr(ctx, x, cy - h / 2, w, h, 3);
  ctx.fill();
  drawText(ctx, text, x + 5, cy + 0.5, { size: 10, weight: 700, fill: fg, baseline: 'middle' });
  ctx.restore();
  return w;
}

// ---------------------------------------------------------------------------
// Static workshop test-range background (rendered once, cached)
// ---------------------------------------------------------------------------

let bgCache: HTMLCanvasElement | null = null;
let bgTried = false;
let noiseCache: HTMLCanvasElement | null = null;

function getNoiseTile(): HTMLCanvasElement | null {
  if (noiseCache) return noiseCache;
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const g = c.getContext('2d');
    if (!g) return null;
    const img = g.createImageData(96, 96);
    const rnd = mulberry32(0x0c0ffee);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 40 + Math.floor(rnd() * 210);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = Math.floor(rnd() * 30);
    }
    g.putImageData(img, 0, 0);
    noiseCache = c;
    return c;
  } catch {
    return null;
  }
}

function drawShelf(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, variant: number): void {
  ctx.save();
  // carcass
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#0c141c');
  g.addColorStop(1, '#070b10');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(140,175,200,0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  const shelfYs = [y + 26, y + 50, y + 72];
  const palette = [
    ['#2b3a46', '#3c3327', '#24343f', '#33402f'],
    ['#3a2e28', '#26343f', '#313c46', '#3b3526'],
    ['#25333d', '#34302a', '#273b35', '#2c3340'],
  ];
  for (let s = 0; s < 3; s++) {
    const baseY = shelfYs[s];
    // items sitting on this shelf
    const items = 4;
    for (let i = 0; i < items; i++) {
      const seed = (s * 7 + i * 13 + variant * 5) % 17;
      const iw = 12 + (seed % 5) * 4;
      const ih = 10 + (seed % 4) * 3 + (i === 1 ? 4 : 0);
      const ix = x + 6 + i * ((w - 12) / items) + (seed % 3);
      const iy = baseY - ih;
      if (ix + iw > x + w - 3) continue;
      ctx.fillStyle = palette[s][(i + variant) % 4];
      ctx.fillRect(ix, iy, iw, ih);
      ctx.fillStyle = 'rgba(210,235,255,0.07)';
      ctx.fillRect(ix, iy, iw, 1.5);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(ix + iw - 1.5, iy, 1.5, ih);
    }
    // shelf board highlight
    ctx.fillStyle = 'rgba(170,205,230,0.12)';
    ctx.fillRect(x + 2, baseY, w - 4, 1.5);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x + 2, baseY + 1.5, w - 4, 1.5);
  }
  ctx.restore();
}

function drawRangeStand(ctx: CanvasRenderingContext2D, cx: number, topY: number, mirror: number): void {
  ctx.save();
  ctx.globalAlpha = 0.80;
  // tripod legs
  ctx.strokeStyle = '#3a4854';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, topY + 42);
  ctx.lineTo(cx - 14 * mirror, topY + 70);
  ctx.moveTo(cx, topY + 42);
  ctx.lineTo(cx + 14 * mirror, topY + 70);
  ctx.moveTo(cx, topY + 42);
  ctx.lineTo(cx, topY + 68);
  ctx.stroke();
  // paper target
  const pw = 34;
  const ph = 44;
  ctx.fillStyle = '#8b887c';
  ctx.fillRect(cx - pw / 2, topY, pw, ph);
  ctx.fillStyle = '#747167';
  ctx.fillRect(cx - pw / 2 + 3, topY + 4, pw - 6, ph - 8);
  // rings
  ctx.strokeStyle = 'rgba(28,30,30,0.65)';
  ctx.lineWidth = 1;
  for (const r of [4, 8, 12]) {
    ctx.beginPath();
    ctx.arc(cx, topY + ph * 0.44, r, 0, TAU);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(30,32,32,0.8)';
  ctx.beginPath();
  ctx.arc(cx, topY + ph * 0.44, 1.8, 0, TAU);
  ctx.fill();
  // clip/clamp
  ctx.fillStyle = '#2b3742';
  ctx.fillRect(cx - 6, topY - 4, 12, 5);
  ctx.fillRect(cx - 1.5, topY + ph, 3, 8);
  ctx.restore();
}

function paintBackground(ctx: CanvasRenderingContext2D): void {
  // ---- base vertical wash -------------------------------------------------
  let g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#05090d');
  g.addColorStop(0.14, '#0a121a');
  g.addColorStop(0.34, '#111c26');
  g.addColorStop(0.412, '#17242f');
  g.addColorStop(0.418, '#1b2a35');
  g.addColorStop(0.62, '#101a22');
  g.addColorStop(1, '#060a0e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // ---- ceiling light pools + fixtures ------------------------------------
  for (const lx of [138, 502]) {
    const lg = ctx.createRadialGradient(lx, 2, 4, lx, 26, 170);
    lg.addColorStop(0, 'rgba(190,226,255,0.20)');
    lg.addColorStop(0.45, 'rgba(130,180,220,0.07)');
    lg.addColorStop(1, 'rgba(120,170,210,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(lx - 170, 0, 340, 170);
  }
  ctx.fillStyle = 'rgba(205,235,255,0.42)';
  for (const lx of [138, 502]) {
    ctx.beginPath();
    ctx.moveTo(lx - 22, 2);
    ctx.lineTo(lx + 22, 2);
    ctx.lineTo(lx + 28, 8);
    ctx.lineTo(lx - 28, 8);
    ctx.closePath();
    ctx.fill();
  }
  // ceiling truss hints
  ctx.strokeStyle = 'rgba(150,185,210,0.07)';
  ctx.lineWidth = 1;
  for (const y of [18, 30]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // ---- back wall ----------------------------------------------------------
  // panel seams
  ctx.strokeStyle = 'rgba(140,180,205,0.06)';
  ctx.lineWidth = 1;
  for (let x = 36; x < W; x += 58) {
    ctx.beginPath();
    ctx.moveTo(x, 40);
    ctx.lineTo(x, HORIZON);
    ctx.stroke();
  }
  // horizontal trim
  ctx.fillStyle = 'rgba(150,190,215,0.10)';
  ctx.fillRect(0, 40, W, 1);
  // pegboard patch (center-left)
  ctx.fillStyle = 'rgba(170,200,220,0.07)';
  for (let py = 56; py < 116; py += 10) {
    for (let px = 116; px < 236; px += 12) {
      ctx.fillRect(px, py, 1.5, 1.5);
    }
  }
  // hanging tools silhouettes on pegboard
  ctx.strokeStyle = 'rgba(10,14,18,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(136, 62); ctx.lineTo(136, 82);
  ctx.moveTo(130, 62); ctx.lineTo(142, 62);
  ctx.moveTo(160, 60); ctx.lineTo(160, 86);
  ctx.moveTo(166, 64); ctx.lineTo(166, 84);
  ctx.moveTo(188, 62); ctx.lineTo(198, 88);
  ctx.moveTo(210, 60); ctx.lineTo(210, 84); ctx.lineTo(218, 84);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(150, 72); ctx.lineTo(150, 92);
  ctx.stroke();

  // wall-mounted shelf units at the sides
  drawShelf(ctx, 12, 54, 96, 94, 1);
  drawShelf(ctx, 532, 54, 96, 94, 2);

  // faint wall glow from range lamps
  const wallGlow = ctx.createRadialGradient(320, 122, 10, 320, 122, 230);
  wallGlow.addColorStop(0, 'rgba(130,185,220,0.14)');
  wallGlow.addColorStop(1, 'rgba(130,185,220,0)');
  ctx.fillStyle = wallGlow;
  ctx.fillRect(80, 40, 480, 114);

  // ---- central backstop / target frame ------------------------------------
  ctx.save();
  // steel support posts
  ctx.fillStyle = '#222e39';
  ctx.fillRect(232, 118, 6, 42);
  ctx.fillRect(402, 118, 6, 42);
  ctx.fillStyle = 'rgba(190,220,240,0.14)';
  ctx.fillRect(232, 118, 1.5, 42);
  ctx.fillRect(402, 118, 1.5, 42);
  // top rail
  ctx.fillStyle = '#2b3945';
  ctx.fillRect(224, 118, 192, 4);
  ctx.fillStyle = 'rgba(200,228,246,0.16)';
  ctx.fillRect(224, 118, 192, 1);
  // plywood backstop board
  const boardG = ctx.createLinearGradient(0, 122, 0, 152);
  boardG.addColorStop(0, '#3a3024');
  boardG.addColorStop(1, '#231b13');
  ctx.fillStyle = boardG;
  ctx.fillRect(238, 122, 164, 28);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(238, 122, 164, 28);
  // faded target print on the backstop
  ctx.save();
  ctx.beginPath();
  ctx.rect(238, 122, 164, 28);
  ctx.clip();
  ctx.strokeStyle = 'rgba(235,220,190,0.16)';
  ctx.lineWidth = 1.5;
  for (const r of [8, 15, 22]) {
    ctx.beginPath();
    ctx.ellipse(320, 138, r * 1.25, r * 0.78, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,140,50,0.20)';
  ctx.beginPath();
  ctx.ellipse(320, 138, 4, 3, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  // range number sign on the rail
  ctx.fillStyle = 'rgba(9,14,19,0.85)';
  rr(ctx, 296, 106, 48, 13, 2);
  ctx.fill();
  drawText(ctx, 'LANE 02', 320, 113, { size: 7, weight: 700, fill: 'rgba(170,210,235,0.65)', align: 'center' });
  ctx.restore();

  // ---- paper target stands on the floor -----------------------------------
  drawRangeStand(ctx, 96, 102, 1);
  drawRangeStand(ctx, 544, 102, -1);

  // ---- floor --------------------------------------------------------------
  const fg = ctx.createLinearGradient(0, HORIZON, 0, H);
  fg.addColorStop(0, '#1d2b36');
  fg.addColorStop(0.3, '#16222c');
  fg.addColorStop(0.7, '#0d151c');
  fg.addColorStop(1, '#060a0e');
  ctx.fillStyle = fg;
  ctx.fillRect(0, HORIZON, W, H - HORIZON);

  // baseboard shadow at horizon
  ctx.fillStyle = 'rgba(4,7,10,0.75)';
  ctx.fillRect(0, HORIZON - 3, W, 4);
  ctx.fillStyle = 'rgba(150,200,230,0.12)';
  ctx.fillRect(0, HORIZON, W, 1);

  // floor light pool
  ctx.save();
  ctx.translate(320, 258);
  ctx.scale(1, 0.42);
  const pool = ctx.createRadialGradient(0, 0, 10, 0, 0, 245);
  pool.addColorStop(0, 'rgba(150,205,235,0.14)');
  pool.addColorStop(0.55, 'rgba(130,185,220,0.05)');
  pool.addColorStop(1, 'rgba(130,185,220,0)');
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.arc(0, 0, 245, 0, TAU);
  ctx.fill();
  ctx.restore();

  // firing lane wedge
  ctx.save();
  const laneG = ctx.createLinearGradient(0, HORIZON, 0, H);
  laneG.addColorStop(0, 'rgba(140,195,225,0.10)');
  laneG.addColorStop(1, 'rgba(120,175,205,0.015)');
  ctx.fillStyle = laneG;
  ctx.beginPath();
  ctx.moveTo(311, HORIZON);
  ctx.lineTo(329, HORIZON);
  ctx.lineTo(470, H);
  ctx.lineTo(170, H);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // perspective floor lines converging to vanishing point (320, HORIZON)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, HORIZON, W, H - HORIZON);
  ctx.clip();
  const vpX = 320;
  const vpY = HORIZON;
  ctx.lineWidth = 1;
  // outer lane edges
  ctx.strokeStyle = 'rgba(140,210,240,0.17)';
  ctx.beginPath();
  ctx.moveTo(vpX - 9, vpY); ctx.lineTo(178, 380);
  ctx.moveTo(vpX + 9, vpY); ctx.lineTo(462, 380);
  ctx.stroke();
  // fan lines
  ctx.strokeStyle = 'rgba(130,175,200,0.085)';
  ctx.beginPath();
  for (const bottomX of [40, -80, -320, -560, -800, 600, 720, 960, 1240, 1440]) {
    ctx.moveTo(vpX, vpY);
    ctx.lineTo(bottomX, 380);
  }
  ctx.stroke();
  // horizontal depth lines (spacing grows toward camera)
  const ys = [155, 161, 169, 179, 192, 208, 228, 254, 288, 332];
  for (let i = 0; i < ys.length; i++) {
    const y = ys[i];
    const a = 0.13 - i * 0.009;
    ctx.strokeStyle = `rgba(150,195,220,${Math.max(0.035, a).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  // center-lane distance ticks
  ctx.fillStyle = 'rgba(160,215,245,0.20)';
  for (const y of [170, 186, 206, 232, 266, 310]) {
    const half = 8 + (y - HORIZON) * 0.26;
    ctx.fillRect(vpX - half - 3, y, 3, 1.5);
    ctx.fillRect(vpX + half, y, 3, 1.5);
  }
  ctx.restore();

  // ---- film grain, scanlines, vignette (baked once) -----------------------
  const noise = getNoiseTile();
  if (noise) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    for (let ny = 0; ny < H; ny += 96) {
      for (let nx = 0; nx < W; nx += 96) {
        ctx.drawImage(noise, nx, ny);
      }
    }
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.07)';
  for (let y = 0; y < H; y += 3) {
    ctx.fillRect(0, y, W, 1);
  }
  const vg = ctx.createRadialGradient(320, 182, 120, 320, 182, 400);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(0.7, 'rgba(0,0,0,0.20)');
  vg.addColorStop(1, 'rgba(0,0,0,0.58)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

function getBackground(): HTMLCanvasElement | null {
  if (bgCache) return bgCache;
  if (bgTried) return null;
  bgTried = true;
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    if (!g) return null;
    paintBackground(g);
    bgCache = c;
    return c;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Dynamic range objects
// ---------------------------------------------------------------------------

function drawSoftShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha: number,
): void {
  if (rx <= 0 || ry <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
  g.addColorStop(0, `rgba(0,0,0,${alpha})`);
  g.addColorStop(0.58, `rgba(0,0,0,${(alpha * 0.45).toFixed(3)})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
}

const DIMPLES: ReadonlyArray<readonly [number, number, number]> = [
  [-0.42, 0.22, 0.085],
  [-0.12, 0.42, 0.07],
  [0.24, 0.34, 0.08],
  [0.5, 0.12, 0.06],
  [-0.18, 0.02, 0.065],
  [0.16, -0.02, 0.055],
  [-0.56, -0.12, 0.07],
  [0.42, -0.42, 0.06],
  [0.62, -0.2, 0.05],
  [-0.1, 0.68, 0.06],
  [0.15, 0.62, 0.05],
  [-0.3, -0.56, 0.055],
  [0.02, -0.72, 0.05],
];

function drawFoamBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  time: number,
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y) || r <= 0.5) return;

  // soft contact shadow below
  drawSoftShadow(ctx, x + r * 0.26, y + r * 1.14, r * 1.05, r * 0.34, 0.5);

  // outer warm glow
  ctx.save();
  const glowR = r * (1.62 + 0.05 * Math.sin(time * 3.1));
  const glow = ctx.createRadialGradient(x, y, r * 0.8, x, y, glowR);
  glow.addColorStop(0, 'rgba(255,140,35,0.40)');
  glow.addColorStop(0.45, 'rgba(255,120,24,0.13)');
  glow.addColorStop(1, 'rgba(255,120,24,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, glowR, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.save();
  // shaded body
  const g = ctx.createRadialGradient(
    x - r * 0.36,
    y - r * 0.42,
    r * 0.06,
    x + r * 0.08,
    y + r * 0.08,
    r * 1.06,
  );
  g.addColorStop(0, '#fff0c2');
  g.addColorStop(0.2, '#ffc35c');
  g.addColorStop(0.52, '#ff8a1f');
  g.addColorStop(0.8, '#cf5c09');
  g.addColorStop(1, '#6d2d04');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();

  // clipped foam dimples + bounce light
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.985, 0, TAU);
  ctx.clip();
  for (const [dx, dy, dr] of DIMPLES) {
    ctx.fillStyle = 'rgba(92,36,2,0.20)';
    ctx.beginPath();
    ctx.arc(x + dx * r, y + dy * r, Math.max(0.6, dr * r), 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,214,140,0.10)';
    ctx.beginPath();
    ctx.arc(x + dx * r - dr * r * 0.3, y + dy * r - dr * r * 0.3, Math.max(0.4, dr * r * 0.55), 0, TAU);
    ctx.fill();
  }
  const bounce = ctx.createRadialGradient(
    x + r * 0.55,
    y + r * 0.6,
    r * 0.1,
    x + r * 0.4,
    y + r * 0.5,
    r * 0.9,
  );
  bounce.addColorStop(0, 'rgba(255,190,110,0.28)');
  bounce.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = bounce;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.restore();

  // rim
  ctx.strokeStyle = 'rgba(34,14,2,0.62)';
  ctx.lineWidth = Math.max(1, r * 0.055);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.97, 0, TAU);
  ctx.stroke();

  // specular highlights
  ctx.fillStyle = 'rgba(255,250,232,0.88)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.36, y - r * 0.43, r * 0.24, r * 0.13, -0.62, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,245,220,0.35)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.52, y - r * 0.2, r * 0.08, r * 0.045, -0.4, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawDecoyCube(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  time: number,
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y) || r <= 0.5) return;
  drawSoftShadow(ctx, x + r * 0.18, y + r * 1.06, r * 1.0, r * 0.3, 0.42);

  ctx.save();
  // blue glow
  const glowR = r * 1.55;
  const glow = ctx.createRadialGradient(x, y, r * 0.55, x, y, glowR);
  glow.addColorStop(0, 'rgba(47,143,255,0.32)');
  glow.addColorStop(0.5, 'rgba(47,143,255,0.10)');
  glow.addColorStop(1, 'rgba(47,143,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, glowR, 0, TAU);
  ctx.fill();

  ctx.translate(x, y);
  const wobble = Math.sin(time * 1.15) * 0.14 + Math.sin(time * 0.47 + 1.2) * 0.07;
  ctx.rotate(wobble);
  const s = r * 1.42; // front face size (fits inside the 2r detection box)
  const half = s / 2;
  const d = Math.max(3, r * 0.3);

  // top face
  let g = ctx.createLinearGradient(-half, -half - d, half + d, -half);
  g.addColorStop(0, '#b9dcff');
  g.addColorStop(0.55, '#6aa8f2');
  g.addColorStop(1, '#3f7fd6');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-half, -half);
  ctx.lineTo(-half + d, -half - d);
  ctx.lineTo(half + d, -half - d);
  ctx.lineTo(half, -half);
  ctx.closePath();
  ctx.fill();

  // right face
  g = ctx.createLinearGradient(half, -half, half + d, half);
  g.addColorStop(0, '#1b58b8');
  g.addColorStop(0.6, '#123f8f');
  g.addColorStop(1, '#0a2a66');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(half, -half);
  ctx.lineTo(half + d, -half - d);
  ctx.lineTo(half + d, half - d);
  ctx.lineTo(half, half);
  ctx.closePath();
  ctx.fill();

  // front face
  g = ctx.createLinearGradient(-half, -half, half, half);
  g.addColorStop(0, '#5b9cf0');
  g.addColorStop(0.4, '#2f8fff');
  g.addColorStop(0.78, '#1d6fe0');
  g.addColorStop(1, '#124fb2');
  ctx.fillStyle = g;
  ctx.fillRect(-half, -half, s, s);

  // inner bevel
  ctx.strokeStyle = 'rgba(190,225,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-half + 2.5, -half + 2.5, s - 5, s - 5);

  // edges
  ctx.strokeStyle = 'rgba(205,232,255,0.60)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-half, -half);
  ctx.lineTo(-half + d, -half - d);
  ctx.lineTo(half + d, -half - d);
  ctx.lineTo(half, -half);
  ctx.moveTo(-half + d, -half - d);
  ctx.lineTo(-half + d, half - d);
  ctx.lineTo(half + d, half - d);
  ctx.lineTo(half + d, -half - d);
  ctx.moveTo(-half + d, half - d);
  ctx.lineTo(-half, half);
  ctx.lineTo(half, half);
  ctx.lineTo(half + d, half - d);
  ctx.stroke();

  // gloss streak
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.moveTo(-half + 4, -half + 4);
  ctx.lineTo(-half + 4 + s * 0.32, -half + 4);
  ctx.lineTo(-half + 4 + s * 0.12, half - 6);
  ctx.lineTo(-half + 4, half - 6);
  ctx.closePath();
  ctx.fill();

  // small registration mark (keeps the cube clearly a non-target prop)
  ctx.strokeStyle = 'rgba(255,225,180,0.55)';
  ctx.lineWidth = 1.4;
  const mx = -half + s * 0.64;
  const my = -half + s * 0.62;
  ctx.beginPath();
  ctx.moveTo(mx - 4, my);
  ctx.lineTo(mx + 4, my);
  ctx.moveTo(mx, my - 4);
  ctx.lineTo(mx, my + 4);
  ctx.stroke();
  ctx.restore();
}

function drawOccluder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  time: number,
): void {
  const bw = clampNum(r * 2.5, 72, 140);
  const bh = clampNum(r * 5.6, 150, 250);
  const bx = clampNum(x - bw / 2, 8, W - bw - 8);
  const by = Math.max(30, Math.min(H - 34 - bh, y - bh / 2));

  ctx.save();
  // drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  rr(ctx, bx + 5, by + 5, bw, bh, 5);
  ctx.fill();

  // body
  const g = ctx.createLinearGradient(bx, by, bx + bw, by);
  g.addColorStop(0, '#11161c');
  g.addColorStop(0.2, '#222b34');
  g.addColorStop(0.5, '#161d25');
  g.addColorStop(0.82, '#0f141a');
  g.addColorStop(1, '#070a0e');
  ctx.fillStyle = g;
  rr(ctx, bx, by, bw, bh, 4);
  ctx.fill();

  ctx.save();
  rr(ctx, bx, by, bw, bh, 4);
  ctx.clip();
  // diagonal hatch
  ctx.strokeStyle = 'rgba(190,215,235,0.055)';
  ctx.lineWidth = 1;
  for (let hx = bx - bh; hx < bx + bw + bh; hx += 11) {
    ctx.beginPath();
    ctx.moveTo(hx, by + bh);
    ctx.lineTo(hx + bh, by);
    ctx.stroke();
  }
  // center seam + bolts
  ctx.strokeStyle = 'rgba(170,200,225,0.10)';
  ctx.beginPath();
  ctx.moveTo(bx + bw / 2, by + 16);
  ctx.lineTo(bx + bw / 2, by + bh - 16);
  ctx.stroke();
  ctx.fillStyle = 'rgba(190,215,235,0.22)';
  for (const [ox, oy] of [
    [10, 20],
    [bw - 10, 20],
    [10, bh - 20],
    [bw - 10, bh - 20],
  ]) {
    ctx.beginPath();
    ctx.arc(bx + ox, by + oy, 1.8, 0, TAU);
    ctx.fill();
  }
  // hazard bands
  const stripeOff = time * 16;
  drawHazardStrip(ctx, bx, by, bw, 12, stripeOff);
  drawHazardStrip(ctx, bx, by + bh - 12, bw, 12, -stripeOff);
  // edge highlight
  ctx.strokeStyle = 'rgba(160,195,225,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bx + 2, by + 13);
  ctx.lineTo(bx + 2, by + bh - 13);
  ctx.stroke();
  ctx.restore();

  // border
  ctx.strokeStyle = 'rgba(175,205,230,0.38)';
  ctx.lineWidth = 1.2;
  rr(ctx, bx + 0.5, by + 0.5, bw - 1, bh - 1, 4);
  ctx.stroke();

  // OCCLUDED stamp
  const pulse = 0.7 + 0.3 * Math.abs(Math.sin(time * 5.5));
  const tw = 62;
  const tx = bx + bw / 2 - tw / 2;
  const ty = by + bh / 2 - 9;
  ctx.fillStyle = 'rgba(18,10,2,0.86)';
  rr(ctx, tx, ty, tw, 18, 3);
  ctx.fill();
  ctx.strokeStyle = `rgba(255,176,32,${(0.55 + 0.4 * pulse).toFixed(3)})`;
  ctx.lineWidth = 1;
  rr(ctx, tx + 0.5, ty + 0.5, tw - 1, 17, 3);
  ctx.stroke();
  drawText(ctx, 'OCCLUDED', bx + bw / 2, ty + 9.5, {
    size: 9,
    weight: 700,
    fill: '#ffcf7a',
    align: 'center',
    alpha: 0.75 + 0.25 * pulse,
  });

  // short motion streaks either side of the slab
  ctx.strokeStyle = 'rgba(200,225,245,0.12)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    const sy = by + bh * (0.28 + i * 0.22);
    ctx.beginPath();
    ctx.moveTo(Math.max(4, bx - 22), sy);
    ctx.lineTo(Math.max(6, bx - 6), sy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(Math.min(W - 6, bx + bw + 6), sy + 8);
    ctx.lineTo(Math.min(W - 4, bx + bw + 22), sy + 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSceneObjects(ctx: CanvasRenderingContext2D, snap: SimSnapshot): void {
  const pxPerDeg =
    snap.frame.pxPerDeg > 0 ? snap.frame.pxPerDeg : W / Math.max(1, snap.frame.fovH);
  const projX = (az: number): number => 320 + (az - snap.panDeg) * pxPerDeg;
  const projY = (el: number): number => 180 - (el - snap.tiltDeg) * pxPerDeg;

  // --- decoy cube ----------------------------------------------------------
  const decoy = snap.decoy;
  if (decoy && decoy.visible) {
    const dx = projX(decoy.az);
    const dy = projY(decoy.el);
    const dr = decoy.radiusDeg * pxPerDeg;
    if (dx > -dr * 2.2 && dx < W + dr * 2.2 && dy > -dr * 2.2 && dy < H + dr * 2.2) {
      drawDecoyCube(ctx, dx, dy, dr, snap.time);
    }
  }

  // --- primary foam ball or occluder slab ----------------------------------
  const target = snap.target;
  if (target) {
    const tx = projX(target.az);
    const ty = projY(target.el);
    const tr = target.radiusDeg * pxPerDeg;
    const occluded = target.occluded || !target.visible;
    if (occluded) {
      if (tx > -160 && tx < W + 160 && ty > -120 && ty < H + 120) {
        drawOccluder(ctx, tx, ty, tr, snap.time);
      }
    } else if (tx > -tr * 2.2 && tx < W + tr * 2.2 && ty > -tr * 2.2 && ty < H + tr * 2.2) {
      drawFoamBall(ctx, tx, ty, tr, snap.time);
    }
  }
}

// ---------------------------------------------------------------------------
// Detection overlay (bounding boxes, labels, error vector)
// ---------------------------------------------------------------------------

function drawDetections(ctx: CanvasRenderingContext2D, snap: SimSnapshot): void {
  if (!snap.detections || snap.detections.length === 0) return;
  // Non-targets first so the tracked primary box stays on top.
  const ordered = [...snap.detections].sort((a, b) => Number(a.isTarget) - Number(b.isTarget));

  for (const det of ordered) {
    const box = det.box;
    if (box.x + box.w < -6 || box.y + box.h < -6 || box.x > W + 6 || box.y > H + 6) continue;

    const colorPrimary = det.isTarget && det.source === 'color';
    const stroke = det.isTarget ? (colorPrimary ? '#4be0ff' : '#3dffa0') : '#ffb020';
    const fill = det.isTarget
      ? colorPrimary
        ? 'rgba(75,224,255,0.09)'
        : 'rgba(61,255,160,0.09)'
      : 'rgba(255,176,32,0.05)';
    const labelFg = det.isTarget ? (colorPrimary ? '#03151a' : '#03140b') : '#1a1102';

    ctx.save();
    // translucent fill
    ctx.fillStyle = fill;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    // thin outline
    ctx.strokeStyle = stroke;
    ctx.globalAlpha = det.isTarget ? 0.92 : 0.72;
    ctx.lineWidth = det.isTarget ? 1.6 : 1;
    ctx.strokeRect(box.x + 0.5, box.y + 0.5, Math.max(0, box.w - 1), Math.max(0, box.h - 1));
    // corner ticks
    const tick = Math.min(11, Math.max(5, Math.min(box.w, box.h) * 0.24));
    ctx.lineWidth = det.isTarget ? 2.6 : 1.6;
    ctx.beginPath();
    ctx.moveTo(box.x, box.y + tick);
    ctx.lineTo(box.x, box.y);
    ctx.lineTo(box.x + tick, box.y);
    ctx.moveTo(box.x + box.w - tick, box.y);
    ctx.lineTo(box.x + box.w, box.y);
    ctx.lineTo(box.x + box.w, box.y + tick);
    ctx.moveTo(box.x, box.y + box.h - tick);
    ctx.lineTo(box.x, box.y + box.h);
    ctx.lineTo(box.x + tick, box.y + box.h);
    ctx.moveTo(box.x + box.w - tick, box.y + box.h);
    ctx.lineTo(box.x + box.w, box.y + box.h);
    ctx.lineTo(box.x + box.w, box.y + box.h - tick);
    ctx.stroke();
    ctx.restore();

    // class label
    const labelTxt = det.isTarget
      ? colorPrimary
        ? `${det.label} HSV ${det.confidence.toFixed(2)}`
        : `${det.label} ${det.confidence.toFixed(2)}`
      : `${det.label} ${det.confidence.toFixed(2)}`;
    const tw = measure(ctx, labelTxt, 10, 700) + 10;
    const extra = det.isTarget ? 0 : 27;
    const lx = clampNum(box.x, 4, W - tw - extra - 4);
    let ly = box.y - 17;
    if (ly < 28) ly = Math.min(308, box.y + 3);

    ctx.save();
    ctx.fillStyle = stroke;
    rr(ctx, lx, ly, tw, 14, 2);
    ctx.fill();
    drawText(ctx, labelTxt, lx + 5, ly + 7.5, { size: 10, weight: 700, fill: labelFg });
    if (!det.isTarget) {
      ctx.strokeStyle = 'rgba(255,176,32,0.85)';
      ctx.lineWidth = 1;
      rr(ctx, lx + tw + 3.5, ly + 1.5, 23, 11, 2);
      ctx.stroke();
      drawText(ctx, 'IGN', lx + tw + 7, ly + 7.5, { size: 8, weight: 700, fill: '#ffd28a' });
    }
    ctx.restore();

    if (!det.isTarget) continue;

    // bbox centre marker
    ctx.save();
    ctx.strokeStyle = 'rgba(245,255,250,0.95)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(det.cx - 5, det.cy);
    ctx.lineTo(det.cx - 1.5, det.cy);
    ctx.moveTo(det.cx + 1.5, det.cy);
    ctx.lineTo(det.cx + 5, det.cy);
    ctx.moveTo(det.cx, det.cy - 5);
    ctx.lineTo(det.cx, det.cy - 1.5);
    ctx.moveTo(det.cx, det.cy + 1.5);
    ctx.lineTo(det.cx, det.cy + 5);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(det.cx, det.cy, 1.3, 0, TAU);
    ctx.fill();
    ctx.restore();

    // dashed error vector from frame centre to bbox centre
    const ex = det.cx - 320;
    const ey = 180 - det.cy;
    const len = Math.hypot(ex, ey);
    if (len > 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,98,66,0.95)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(320, 180);
      ctx.lineTo(det.cx, det.cy);
      ctx.stroke();
      ctx.setLineDash([]);
      const ang = Math.atan2(det.cy - 180, det.cx - 320);
      const ah = 8;
      ctx.fillStyle = 'rgba(255,98,66,0.95)';
      ctx.beginPath();
      ctx.moveTo(det.cx, det.cy);
      ctx.lineTo(det.cx - ah * Math.cos(ang - 0.42), det.cy - ah * Math.sin(ang - 0.42));
      ctx.lineTo(det.cx - ah * Math.cos(ang + 0.42), det.cy - ah * Math.sin(ang + 0.42));
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(320, 180, 2.2, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // delta readout pill near the vector midpoint
    const deltaTxt = `Δx ${signed(ex)}px  Δy ${signed(ey)}px`;
    const dw = measure(ctx, deltaTxt, 10, 600) + 10;
    const nx = len > 1 ? -ey / len : 0;
    const ny = len > 1 ? ex / len : -1;
    let dx0 = 320 + ex * 0.5 + nx * 18 - dw / 2;
    let dy0 = 180 + ey * 0.5 + ny * 18 - 7;
    dx0 = clampNum(dx0, 6, W - dw - 6);
    dy0 = clampNum(dy0, 30, 318);
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,20,0.84)';
    rr(ctx, dx0, dy0, dw, 14, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,80,0.55)';
    ctx.lineWidth = 1;
    rr(ctx, dx0 + 0.5, dy0 + 0.5, dw - 1, 13, 3);
    ctx.stroke();
    drawText(ctx, deltaTxt, dx0 + 5, dy0 + 7.5, { size: 10, weight: 600, fill: '#ffbc9a' });
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Framing guides, HUD chrome, state banners
// ---------------------------------------------------------------------------

function drawRollingScan(ctx: CanvasRenderingContext2D, time: number): void {
  const y = ((time * 34) % (H + 80)) - 40;
  const g = ctx.createLinearGradient(0, y, 0, y + 46);
  g.addColorStop(0, 'rgba(180,230,255,0)');
  g.addColorStop(0.5, 'rgba(180,230,255,0.038)');
  g.addColorStop(1, 'rgba(180,230,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y, W, 46);
}

function drawGridAndReticle(ctx: CanvasRenderingContext2D, snap: SimSnapshot): void {
  ctx.save();
  // faint rule-of-thirds grid
  ctx.strokeStyle = 'rgba(210,235,250,0.085)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  for (const x of [W / 3, (W * 2) / 3]) {
    const px = Math.round(x) + 0.5;
    ctx.moveTo(px, 28);
    ctx.lineTo(px, 325);
  }
  for (const y of [H / 3, (H * 2) / 3]) {
    const py = Math.round(y) + 0.5;
    ctx.moveTo(6, py);
    ctx.lineTo(W - 6, py);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // centre reticle
  const locked = !snap.paused && (snap.state === 'tracking' || snap.state === 'reacquiring');
  const col = locked ? 'rgba(160,255,215,0.66)' : 'rgba(140,230,255,0.58)';
  ctx.strokeStyle = col;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(320, 180, 10, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(304, 180);
  ctx.lineTo(307, 180);
  ctx.moveTo(333, 180);
  ctx.lineTo(336, 180);
  ctx.moveTo(320, 164);
  ctx.lineTo(320, 167);
  ctx.moveTo(320, 193);
  ctx.lineTo(320, 196);
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(320, 180, 1.2, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawFrameBrackets(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  const arm = 16;
  const xl = 7;
  const xr = W - 7;
  const yt = 29;
  const yb = 323;
  // faint cyan side tint rails
  ctx.strokeStyle = 'rgba(80,225,255,0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(xl, yt + arm + 8);
  ctx.lineTo(xl, yb - arm - 8);
  ctx.moveTo(xr, yt + arm + 8);
  ctx.lineTo(xr, yb - arm - 8);
  ctx.stroke();
  // corner brackets
  ctx.strokeStyle = 'rgba(80,225,255,0.66)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(xl, yt + arm);
  ctx.lineTo(xl, yt);
  ctx.lineTo(xl + arm, yt);
  ctx.moveTo(xr - arm, yt);
  ctx.lineTo(xr, yt);
  ctx.lineTo(xr, yt + arm);
  ctx.moveTo(xl, yb - arm);
  ctx.lineTo(xl, yb);
  ctx.lineTo(xl + arm, yb);
  ctx.moveTo(xr - arm, yb);
  ctx.lineTo(xr, yb);
  ctx.lineTo(xr, yb - arm);
  ctx.stroke();
  ctx.restore();
}

function drawTopHud(ctx: CanvasRenderingContext2D, snap: SimSnapshot): void {
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, 26);
  g.addColorStop(0, 'rgba(3,7,11,0.93)');
  g.addColorStop(1, 'rgba(3,7,11,0.58)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 25);
  ctx.fillStyle = 'rgba(120,220,255,0.22)';
  ctx.fillRect(0, 25, W, 1);

  drawText(ctx, 'CAM-01 · 1920×1080 → 640×360 · 30 FPS', 10, 13.5, {
    size: 10,
    weight: 600,
    fill: '#cfe7f3',
  });

  const yolo = snap.mode === 'yolo';
  const modeTxt = yolo
    ? `YOLOv8n · ${snap.stats.inferenceMs.toFixed(1)} ms`
    : `HSV COLOR TRACKER · ${snap.stats.inferenceMs.toFixed(1)} ms`;
  const modeW = measure(ctx, modeTxt, 10, 700);
  const modeX = W - 10 - modeW;
  drawText(ctx, modeTxt, modeX, 13.5, {
    size: 10,
    weight: 700,
    fill: yolo ? '#8fe9ff' : '#9dffc4',
  });

  // REC indicator + elapsed clock
  const recTxt = `REC ${fmtClock(snap.stats.uptime)}`;
  const recW = measure(ctx, recTxt, 10, 700);
  const dotX = modeX - 14 - recW - 8;
  const pulse = 0.55 + 0.45 * Math.abs(Math.sin(snap.time * 5));
  ctx.fillStyle = `rgba(255,70,70,${pulse.toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(dotX, 13.5, 3.1, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = `rgba(255,120,110,${(0.3 + 0.5 * pulse).toFixed(3)})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(dotX, 13.5, 5.3, 0, TAU);
  ctx.stroke();
  drawText(ctx, recTxt, dotX + 9, 13.5, { size: 10, weight: 700, fill: '#ffd9d4' });
  ctx.restore();
}

interface StateChipStyle {
  bg: string;
  fg: string;
  label: string;
}

const STATE_STYLES: Record<string, StateChipStyle> = {
  tracking: { bg: '#3dffa0', fg: '#04150c', label: 'TRACKING' },
  lost: { bg: '#ff614f', fg: '#1c0502', label: 'LOST' },
  searching: { bg: '#ffb020', fg: '#1a1102', label: 'SEARCHING' },
  reacquiring: { bg: '#4be0ff', fg: '#03151a', label: 'REACQUIRING' },
  paused: { bg: '#95a1ab', fg: '#0a0f13', label: 'PAUSED' },
};

function drawBottomHud(ctx: CanvasRenderingContext2D, snap: SimSnapshot): void {
  const yTop = 327;
  ctx.save();
  const g = ctx.createLinearGradient(0, yTop, 0, H);
  g.addColorStop(0, 'rgba(3,7,11,0.64)');
  g.addColorStop(0.35, 'rgba(3,7,11,0.88)');
  g.addColorStop(1, 'rgba(3,7,11,0.95)');
  ctx.fillStyle = g;
  ctx.fillRect(0, yTop, W, H - yTop);
  ctx.fillStyle = 'rgba(120,220,255,0.20)';
  ctx.fillRect(0, yTop, W, 1);

  const cy = yTop + (H - yTop) / 2 + 0.5;
  const style = snap.paused
    ? STATE_STYLES.paused
    : STATE_STYLES[snap.state] ?? STATE_STYLES.searching;
  let x = 10;
  const chipW = measure(ctx, style.label, 10, 700) + 12;
  ctx.fillStyle = style.bg;
  rr(ctx, x, cy - 8, chipW, 16, 3);
  ctx.fill();
  drawText(ctx, style.label, x + 6, cy + 0.5, { size: 10, weight: 700, fill: style.fg });
  x += chipW + 11;

  const items: Array<{ text: string; fill: string }> = [
    { text: `PAN ${signed(snap.panDeg, 2)}°  TILT ${signed(snap.tiltDeg, 2)}°`, fill: '#d6ecf8' },
  ];
  if (snap.bboxCenter) {
    items.push({
      text: `ERR ${signed(snap.errorPx.x)}, ${signed(snap.errorPx.y)} px`,
      fill: '#ffc7a3',
    });
    items.push({
      text: `TGT ${snap.bboxCenter.x.toFixed(0)}, ${snap.bboxCenter.y.toFixed(0)}`,
      fill: '#bfe3f5',
    });
    if (snap.confidence !== null) {
      items.push({
        text: `CONF ${snap.confidence.toFixed(2)}`,
        fill: snap.mode === 'color' ? '#9fe9ff' : '#a6ffd0',
      });
    }
  } else {
    items.push({ text: 'ERR —  TGT —', fill: '#93a7b5' });
  }

  for (const item of items) {
    const w = measure(ctx, item.text, 10, 600);
    if (x + w > W - 8) break;
    drawText(ctx, item.text, x, cy + 0.5, { size: 10, weight: 600, fill: item.fill });
    x += w + 12;
  }
  ctx.restore();
}

function drawStateBanners(ctx: CanvasRenderingContext2D, snap: SimSnapshot): void {
  if (snap.paused) return;
  const time = snap.time;

  if (snap.state === 'lost') {
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    const w = 326;
    const x = (W - w) / 2;
    const y = 46;
    const h = 24;
    ctx.save();
    ctx.fillStyle = 'rgba(26,13,3,0.88)';
    rr(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.strokeStyle = `rgba(255,176,32,${(0.55 + 0.4 * pulse).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 4);
    ctx.stroke();
    // warning triangle
    const tx = x + 15;
    const ty = y + 12;
    ctx.fillStyle = '#ffb020';
    ctx.beginPath();
    ctx.moveTo(tx, ty - 6);
    ctx.lineTo(tx + 6.5, ty + 5);
    ctx.lineTo(tx - 6.5, ty + 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1a1102';
    ctx.fillRect(tx - 0.8, ty - 2.5, 1.6, 4.2);
    ctx.fillRect(tx - 0.8, ty + 2.4, 1.6, 1.5);
    drawText(ctx, 'TARGET LOST — HOLDING LAST AIM', W / 2 + 6, y + 12.5, {
      size: 12,
      weight: 700,
      fill: '#ffd58c',
      align: 'center',
    });
    drawHazardStrip(ctx, x, y + h + 4, w, 5, time * 26);
    ctx.restore();
  } else if (snap.state === 'searching') {
    // slow vertical scan line sweeping across the feed
    const sx = 14 + ((time * 92) % (W - 28));
    ctx.save();
    const sg = ctx.createLinearGradient(sx - 26, 0, sx + 26, 0);
    sg.addColorStop(0, 'rgba(255,190,80,0)');
    sg.addColorStop(0.5, 'rgba(255,200,110,0.15)');
    sg.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - 26, 27, 52, 299);
    ctx.fillStyle = 'rgba(255,226,165,0.42)';
    ctx.fillRect(sx - 1, 27, 2, 299);
    ctx.restore();

    const w = 286;
    const x = (W - w) / 2;
    const y = 46;
    const h = 24;
    ctx.save();
    ctx.fillStyle = 'rgba(26,18,3,0.88)';
    rr(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,176,32,0.78)';
    ctx.lineWidth = 1.2;
    rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 4);
    ctx.stroke();
    drawText(ctx, 'SEARCHING — SLOW SWEEP', W / 2, y + 12.5, {
      size: 12,
      weight: 700,
      fill: '#ffd27a',
      align: 'center',
    });
    // sweep progress track with moving dot
    const tx0 = x + 14;
    const tw = w - 28;
    const ty = y + h + 8;
    ctx.fillStyle = 'rgba(255,176,32,0.20)';
    rr(ctx, tx0, ty, tw, 3, 1.5);
    ctx.fill();
    const frac = ((time * 0.27) % 1 + 1) % 1;
    ctx.fillStyle = '#ffb020';
    ctx.beginPath();
    ctx.arc(tx0 + frac * tw, ty + 1.5, 3, 0, TAU);
    ctx.fill();
    ctx.restore();
  } else if (snap.state === 'reacquiring') {
    const pulse = 0.55 + 0.45 * Math.abs(Math.sin(time * 12));
    const w = 178;
    const x = (W - w) / 2;
    const y = 46;
    const h = 38;
    ctx.save();
    ctx.fillStyle = 'rgba(4,20,26,0.86)';
    rr(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.strokeStyle = `rgba(75,224,255,${(0.45 + 0.5 * pulse).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 4);
    ctx.stroke();
    drawText(ctx, 'REACQUIRING…', W / 2, y + 13, {
      size: 12,
      weight: 700,
      fill: '#9ff2ff',
      align: 'center',
    });
    // fake lock-progress bar cycling every 0.25 s
    const bx = x + 16;
    const bw = w - 32;
    const by = y + 24;
    ctx.fillStyle = 'rgba(75,224,255,0.16)';
    rr(ctx, bx, by, bw, 5, 2);
    ctx.fill();
    const prog = (((time / 0.25) % 1) + 1) % 1;
    ctx.fillStyle = '#4be0ff';
    rr(ctx, bx, by, Math.max(2, bw * prog), 5, 2);
    ctx.fill();
    // inner corner ticks
    ctx.strokeStyle = 'rgba(160,244,255,0.65)';
    ctx.lineWidth = 1;
    for (const [cx0, cy0, s1, s2] of [
      [x + 4, y + 4, 1, 1],
      [x + w - 4, y + 4, -1, 1],
      [x + 4, y + h - 4, 1, -1],
      [x + w - 4, y + h - 4, -1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx0 + 5 * s1, cy0);
      ctx.lineTo(cx0, cy0);
      ctx.lineTo(cx0, cy0 + 5 * s2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPausedOverlay(ctx: CanvasRenderingContext2D, snap: SimSnapshot): void {
  if (!snap.paused) return;
  ctx.save();
  ctx.fillStyle = 'rgba(4,8,12,0.62)';
  ctx.fillRect(0, 0, W, H);
  // faint diagonal hatch
  ctx.strokeStyle = 'rgba(200,225,240,0.035)';
  ctx.lineWidth = 1;
  for (let hx = -H; hx < W + H; hx += 16) {
    ctx.beginPath();
    ctx.moveTo(hx, H);
    ctx.lineTo(hx + H, 0);
    ctx.stroke();
  }
  const bw = 196;
  const bh = 64;
  const bx = (W - bw) / 2;
  const by = 148;
  ctx.fillStyle = 'rgba(8,13,18,0.92)';
  rr(ctx, bx, by, bw, bh, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,212,230,0.45)';
  ctx.lineWidth = 1.2;
  rr(ctx, bx + 0.5, by + 0.5, bw - 1, bh - 1, 6);
  ctx.stroke();
  // pause icon
  ctx.fillStyle = '#dbe8f1';
  rr(ctx, bx + 22, by + 18, 7, 24, 1.5);
  ctx.fill();
  rr(ctx, bx + 35, by + 18, 7, 24, 1.5);
  ctx.fill();
  drawText(ctx, 'PAUSED', bx + 56, by + 30, { size: 23, weight: 700, fill: '#eef5fa' });
  drawText(ctx, 'FEED FROZEN · HOLD', W / 2, by + 52, {
    size: 9,
    weight: 600,
    fill: '#9fb3c2',
    align: 'center',
    spacing: 1.2,
  });
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Draw a complete synthetic camera feed (backdrop, moving props, detections,
 * HUD, state banners) for the given snapshot. Scales 640×360 logical
 * coordinates onto whatever backing size `ctx.canvas` has and restores the
 * context afterwards. Pure Canvas2D and deterministic for a given snapshot.
 */
export function renderCameraView(ctx: CanvasRenderingContext2D, snap: SimSnapshot): void {
  if (!ctx || !snap) return;
  const cw = ctx.canvas && ctx.canvas.width > 0 ? ctx.canvas.width : W;
  const ch = ctx.canvas && ctx.canvas.height > 0 ? ctx.canvas.height : H;

  ctx.save();
  try {
    ctx.setTransform(cw / W, 0, 0, ch / H, 0, 0);
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    // 1. static workshop-range backdrop (cached offscreen)
    const bg = getBackground();
    if (bg) ctx.drawImage(bg, 0, 0, W, H);
    else paintBackground(ctx);

    // 2. moving range props (foam ball, decoy cube, occluder slab)
    drawSceneObjects(ctx, snap);

    // 3. subtle rolling scan band
    drawRollingScan(ctx, snap.time);

    // 4. framing guides + centre reticle
    drawGridAndReticle(ctx, snap);

    // 5. detector overlay (bboxes, labels, error vector)
    drawDetections(ctx, snap);

    // 6. state banners on the feed
    drawStateBanners(ctx, snap);

    // 7. paused dim + modal
    drawPausedOverlay(ctx, snap);

    // 8. HUD chrome kept crisp above the dim layer
    drawFrameBrackets(ctx);
    drawTopHud(ctx, snap);
    drawBottomHud(ctx, snap);
  } finally {
    ctx.restore();
  }
}

/** Alias kept for callers that prefer the draw* naming. */
export const drawCameraView = renderCameraView;
