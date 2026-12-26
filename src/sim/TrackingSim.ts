import { FRAME_H, FRAME_W } from './types';
import type {
  Box,
  Detection,
  DetectionMode,
  PidSnapshot,
  SerialLogEntry,
  SimConfig,
  SimHistoryPoint,
  SimSnapshot,
  TrackingState,
  Vec2,
} from './types';
import { PID } from './pid';

/** Default configuration for the tracking simulation. */
export const DEFAULT_SIM_CONFIG: SimConfig = {
  mode: 'yolo',
  autoLoss: true,
  paused: false,
  fovH: 50,
  camera: 'zoom',
  targetSpeed: 1,
};

/** Default horizontal FOV for each lens preset (degrees). */
export const CAMERA_FOV = { zoom: 50, webcam: 78 } as const;

/**
 * Shared PID gains (pixel error → deg/s). Tuned for the 640×360 frame at
 * 12.8 px/deg (zoom lens): fast lock-on, low steady-state lag, no steady
 * oscillation. The exported constant is the single source of truth for UI copy.
 */
export const PID_GAINS = { kp: 0.44, ki: 0.16, kd: 0.015 };

const PAN_OUT_LIMIT = 40; // deg/s
const TILT_OUT_LIMIT = 26; // deg/s
const INTEGRAL_LIMIT = 25; // px·s
const DERIVATIVE_TAU = 0.045; // s
const DEADBAND = 0.6; // px

const PAN_MIN = -80;
const PAN_MAX = 80;
const TILT_MIN = -20;
const TILT_MAX = 35;

const REACQUIRE_SECONDS = 0.25;
const LOST_HOLD_SECONDS = 0.9;
const AUTO_OCCLUSION_SECONDS = 2.8;
const AUTO_LOSS_MIN = 22;
const AUTO_LOSS_MAX = 28;

const SWEEP_PAN_AMP = 8; // deg
const SWEEP_PAN_W = 0.9; // rad/s
const SWEEP_TILT_AMP = 3; // deg
const SWEEP_TILT_W = 0.7; // rad/s

const TX_PERIOD = 0.02; // 50 Hz host setpoint frames
const RX_PERIOD = 0.08; // ~12.5 Hz telemetry
const LOG_TX_MIN = 0.12; // s between logged TX frames
const LOG_RX_MIN = 0.12; // s between logged RX frames
const LOG_BUS_MIN = 0.15; // s between logged bus packet bursts
const MAX_LOG = 48;
const MAX_HISTORY = 240;
const HIST_PERIOD = 1 / 30;

const RNG_SEED = 0x5eed1234;

const PRIMARY = {
  id: 'foam_ball',
  label: 'foam_ball',
  color: '#ff8a1f',
  radiusDeg: 2.15,
} as const;

const DECOY = {
  id: 'decoy_cube',
  label: 'decoy_cube',
  color: '#2f8fff',
  radiusDeg: 1.7,
} as const;

const FRAME_CX = FRAME_W / 2;
const FRAME_CY = FRAME_H / 2;
const DEG_PER_COUNT = 0.087890625; // 4096 counts / 360°

// ---------------------------------------------------------------------------
// Deterministic trajectory + PRNG helpers
// ---------------------------------------------------------------------------

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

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

/** Primary target azimuth (deg, + = right). Starts near +10.9° at t=0. */
function primaryAzAt(t: number): number {
  return 13.5 * Math.sin(0.39 * t + 0.82) + 3.8 * Math.sin(0.86 * t + 0.28);
}

/** Primary target elevation (deg, + = up). Starts near +5.1° at t=0. */
function primaryElAt(t: number): number {
  return 6.4 * Math.sin(0.59 * t + 0.8) + 1.8 * Math.sin(1.05 * t + 0.28);
}

/** Decoy cube azimuth (deg). Independent Lissajous path inside ±21°. */
function decoyAzAt(t: number): number {
  return 16.5 * Math.sin(0.33 * t + 2.15) + 3.8 * Math.sin(0.81 * t + 0.5);
}

/** Decoy cube elevation (deg). Independent path inside ±9°. */
function decoyElAt(t: number): number {
  return 5.6 * Math.sin(0.61 * t + 1.05) + 2.8 * Math.sin(1.07 * t + 2.4);
}

function fmt2(v: number): string {
  return (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
}

function hex2(n: number): string {
  return (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
}

// ---------------------------------------------------------------------------
// TrackingSim
// ---------------------------------------------------------------------------

export class TrackingSim {
  private config: SimConfig;
  private rng: () => number = mulberry32(RNG_SEED);

  private time = 0;
  private lastDt = 1 / 60;
  private state: TrackingState = 'searching';

  private pan = 0;
  private tilt = 0;
  private panVel = 0;
  private tiltVel = 0;

  private errorPx: Vec2 = { x: 0, y: 0 };
  private errorNorm: Vec2 = { x: 0, y: 0 };
  private errorDeg: Vec2 = { x: 0, y: 0 };

  private readonly panPid: PID;
  private readonly tiltPid: PID;

  private bbox: Box | null = null;
  private bboxCenter: Vec2 | null = null;
  private confidence: number | null = null;
  private detections: Detection[] = [];

  private targetAz = 0;
  private targetEl = 0;
  private decoyAz = 0;
  private decoyEl = 0;

  private occlusionRemaining = 0;
  private lostFor = 0;
  private detectionTime = 0;
  private lossPan = 0;
  private lossTilt = 0;

  private autoTimer = 0;
  private nextAutoInterval = 24;

  private txCount = 0;
  private rxCount = 0;
  private busCount = 0;
  private lastTx = '';
  private lastRx = '';
  private log: SerialLogEntry[] = [];
  private txTimer = 0;
  private rxTimer = 0;
  private lastTxLog = -1e9;
  private lastRxLog = -1e9;
  private lastBusLog = -1e9;

  private history: SimHistoryPoint[] = [];
  private histTimer = 0;

  private frames = 0;
  private trackingTime = 0;
  private losses = 0;
  private reacquisitions = 0;
  private inferenceMs = 6.5;
  private fps = 60;
  private avgAbsErrorPx = 0;

  constructor(config: Partial<SimConfig> = {}) {
    this.config = TrackingSim.resolveConfig(DEFAULT_SIM_CONFIG, config);
    this.panPid = new PID({
      ...PID_GAINS,
      outLimit: PAN_OUT_LIMIT,
      integralLimit: INTEGRAL_LIMIT,
      derivativeTau: DERIVATIVE_TAU,
      deadband: DEADBAND,
    });
    this.tiltPid = new PID({
      ...PID_GAINS,
      outLimit: TILT_OUT_LIMIT,
      integralLimit: INTEGRAL_LIMIT,
      derivativeTau: DERIVATIVE_TAU,
      deadband: DEADBAND,
    });
    this.reset();
  }

  private static resolveConfig(base: SimConfig, patch: Partial<SimConfig>): SimConfig {
    const next: SimConfig = { ...base };
    if (patch.camera === 'zoom' || patch.camera === 'webcam') {
      const cameraChanged = patch.camera !== base.camera;
      next.camera = patch.camera;
      if (cameraChanged && patch.fovH === undefined) {
        next.fovH = CAMERA_FOV[patch.camera];
      }
    }
    if (patch.mode === 'yolo' || patch.mode === 'color') next.mode = patch.mode;
    if (typeof patch.autoLoss === 'boolean') next.autoLoss = patch.autoLoss;
    if (typeof patch.paused === 'boolean') next.paused = patch.paused;
    if (patch.fovH !== undefined && Number.isFinite(patch.fovH)) {
      next.fovH = clamp(patch.fovH, 20, 120);
    }
    if (patch.targetSpeed !== undefined && Number.isFinite(patch.targetSpeed)) {
      next.targetSpeed = clamp(patch.targetSpeed, 0, 3);
    }
    return next;
  }

  /** Partial update of configuration; mode/camera changes apply immediately. */
  configure(patch: Partial<SimConfig>): void {
    const prev = this.config;
    const next = TrackingSim.resolveConfig(prev, patch);
    this.config = next;

    if (!prev.autoLoss && next.autoLoss) {
      this.autoTimer = 0;
      this.nextAutoInterval = this.drawAutoInterval();
    } else if (prev.autoLoss && !next.autoLoss) {
      this.autoTimer = 0;
    }

    const modeChanged = prev.mode !== next.mode;
    if (modeChanged) this.inferenceMs = this.sampleInference();

    const viewChanged =
      modeChanged || prev.camera !== next.camera || prev.fovH !== next.fovH;
    const speedChanged = prev.targetSpeed !== next.targetSpeed;
    if (viewChanged || speedChanged) {
      this.updateLivePositions();
      // Recompute detections right away so paused / mid-frame snapshots match
      // the new mode or lens without waiting for the next step.
      this.runDetection();
    }
  }

  /** Advance the simulation by dt seconds (clamped to [0.5 ms, 100 ms]). */
  step(dt: number): void {
    if (this.config.paused) return;
    if (!Number.isFinite(dt) || dt <= 0) return;
    const h = clamp(dt, 0.0005, 0.1);
    this.lastDt = h;
    this.time += h;
    this.frames += 1;

    // Smoothed frame-rate estimate.
    this.fps += (1 / h - this.fps) * Math.min(1, h / 0.3);

    // --- Occlusion countdown + auto-loss scheduler -------------------------
    const wasOccluded = this.occlusionRemaining > 0;
    if (wasOccluded) {
      this.occlusionRemaining = Math.max(0, this.occlusionRemaining - h);
    }
    let occluded = this.occlusionRemaining > 0;
    if (wasOccluded && !occluded) {
      // Occlusion just ended: restart the auto-loss tracking timer.
      this.autoTimer = 0;
      this.nextAutoInterval = this.drawAutoInterval();
    }
    if (!occluded && this.config.autoLoss && this.state === 'tracking') {
      this.autoTimer += h;
      if (this.autoTimer >= this.nextAutoInterval) {
        this.occlusionRemaining = AUTO_OCCLUSION_SECONDS;
        occluded = true;
        this.autoTimer = 0;
        this.nextAutoInterval = this.drawAutoInterval();
      }
    }

    // --- World state + synthetic detector output ---------------------------
    this.updateLivePositions();
    this.runDetection();

    const center = this.bboxCenter;
    if (center) {
      this.detectionTime += h;
      this.lostFor = 0;

      const errX = center.x - FRAME_CX;
      const errY = FRAME_CY - center.y;
      const pxPerDeg = FRAME_W / this.config.fovH;
      this.errorPx = { x: errX, y: errY };
      this.errorNorm = { x: errX / FRAME_CX, y: errY / FRAME_CY };
      this.errorDeg = { x: errX / pxPerDeg, y: errY / pxPerDeg };

      // State machine: reacquire latch before declaring a full lock.
      if (this.state !== 'tracking') {
        if (this.detectionTime < REACQUIRE_SECONDS) {
          this.state = 'reacquiring';
        } else {
          if (this.state === 'reacquiring') this.reacquisitions += 1;
          this.state = 'tracking';
        }
      }

      // PID: pixel error → angular velocity, integrated into aim.
      const panOut = this.panPid.update(errX, h);
      const tiltOut = this.tiltPid.update(errY, h);
      this.panVel = panOut;
      this.tiltVel = tiltOut;
      this.pan = clamp(this.pan + panOut * h, PAN_MIN, PAN_MAX);
      this.tilt = clamp(this.tilt + tiltOut * h, TILT_MIN, TILT_MAX);

      if (this.state === 'tracking') this.trackingTime += h;

      const absMean = (Math.abs(errX) + Math.abs(errY)) / 2;
      this.avgAbsErrorPx += (absMean - this.avgAbsErrorPx) * Math.min(1, h / 0.5);
    } else {
      // --- Target missing: hold, then sweep ---------------------------------
      this.detectionTime = 0;
      this.errorPx = { x: 0, y: 0 };
      this.errorNorm = { x: 0, y: 0 };
      this.errorDeg = { x: 0, y: 0 };
      this.panVel = 0;
      this.tiltVel = 0;

      if (this.state !== 'lost' && this.state !== 'searching') {
        // Entering loss from tracking / reacquiring.
        this.losses += 1;
        this.lossPan = this.pan;
        this.lossTilt = this.tilt;
        this.state = 'lost';
      }
      this.lostFor += h;
      this.panPid.reset();
      this.tiltPid.reset();

      if (this.state === 'lost' && this.lostFor >= LOST_HOLD_SECONDS + 1e-4) {
        this.state = 'searching';
      }
      if (this.state === 'searching') {
        const s = Math.max(0, this.lostFor - LOST_HOLD_SECONDS);
        const nextPan = clamp(
          this.lossPan + SWEEP_PAN_AMP * Math.sin(SWEEP_PAN_W * s),
          PAN_MIN,
          PAN_MAX,
        );
        const nextTilt = clamp(
          this.lossTilt + SWEEP_TILT_AMP * Math.sin(SWEEP_TILT_W * s),
          TILT_MIN,
          TILT_MAX,
        );
        this.panVel = (nextPan - this.pan) / h;
        this.tiltVel = (nextTilt - this.tilt) / h;
        this.pan = nextPan;
        this.tilt = nextTilt;
      }
    }

    // --- Serial link simulation (runs whenever not paused) -----------------
    const enabled = this.state === 'tracking' || this.state === 'reacquiring';
    this.updateSerial(h, enabled);
    this.pushHistory(h);
  }

  /** Full fresh snapshot; all nested objects/arrays are copies. */
  snapshot(): SimSnapshot {
    const pxPerDeg = FRAME_W / this.config.fovH;
    const occluded = this.occlusionRemaining > 0;
    const paused = this.config.paused;
    const panTerms = this.panPid.getTerms();
    const tiltTerms = this.tiltPid.getTerms();

    const pid: PidSnapshot = {
      panP: panTerms.p,
      panI: panTerms.i,
      panD: panTerms.d,
      panOut: panTerms.out,
      tiltP: tiltTerms.p,
      tiltI: tiltTerms.i,
      tiltD: tiltTerms.d,
      tiltOut: tiltTerms.out,
    };

    let message: string;
    if (paused) {
      message = 'PAUSED — HOLD';
    } else if (this.state === 'tracking') {
      message = 'LOCK · foam_ball';
    } else if (this.state === 'lost') {
      message = 'TARGET LOST — HOLDING';
    } else if (this.state === 'searching') {
      message = 'SEARCHING — SWEEP';
    } else {
      message = 'REACQUIRING…';
    }

    return {
      time: this.time,
      dt: this.lastDt,
      frame: { w: FRAME_W, h: FRAME_H, fovH: this.config.fovH, pxPerDeg },
      state: this.state,
      paused,
      mode: this.config.mode,
      autoLoss: this.config.autoLoss,
      panDeg: this.pan,
      tiltDeg: this.tilt,
      panVel: this.panVel,
      tiltVel: this.tiltVel,
      errorPx: { ...this.errorPx },
      errorNorm: { ...this.errorNorm },
      errorDeg: { ...this.errorDeg },
      pid,
      pidGains: { ...PID_GAINS },
      bbox: this.bbox ? { ...this.bbox } : null,
      bboxCenter: this.bboxCenter ? { ...this.bboxCenter } : null,
      confidence: this.confidence,
      detections: this.detections.map((d) => ({ ...d, box: { ...d.box } })),
      target: {
        id: PRIMARY.id,
        label: PRIMARY.label,
        az: this.targetAz,
        el: this.targetEl,
        visible: !occluded,
        occluded,
        color: PRIMARY.color,
        radiusDeg: PRIMARY.radiusDeg,
      },
      decoy: {
        id: DECOY.id,
        label: DECOY.label,
        az: this.decoyAz,
        el: this.decoyEl,
        visible: true,
        color: DECOY.color,
        radiusDeg: DECOY.radiusDeg,
      },
      lostFor: this.lostFor,
      occludedRemaining: this.occlusionRemaining,
      serial: {
        txCount: this.txCount,
        rxCount: this.rxCount,
        busCount: this.busCount,
        lastTx: this.lastTx,
        lastRx: this.lastRx,
        log: this.log.map((e) => ({ ...e })),
        baudHost: 115200,
        baudBus: 1000000,
      },
      history: this.history.map((p) => ({ ...p })),
      stats: {
        uptime: this.time,
        trackingTime: this.trackingTime,
        frames: this.frames,
        losses: this.losses,
        reacquisitions: this.reacquisitions,
        inferenceMs: this.inferenceMs,
        fps: this.fps,
        targetPx: 2 * PRIMARY.radiusDeg * pxPerDeg,
        avgAbsErrorPx: this.avgAbsErrorPx,
        linkOk: !paused,
      },
      message,
    };
  }

  /** Hide the primary target for `seconds` (temporary occlusion / target loss). */
  triggerOcclusion(seconds = 3.0): void {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const s = clamp(seconds, 0.01, 60);
    this.occlusionRemaining = Math.max(this.occlusionRemaining, s);
  }

  /** Reset simulation state + PRNG to initial conditions, keeping config. */
  reset(): void {
    this.rng = mulberry32(RNG_SEED);
    this.time = 0;
    this.lastDt = 1 / 60;
    this.state = 'searching';

    this.pan = 0;
    this.tilt = 0;
    this.panVel = 0;
    this.tiltVel = 0;
    this.errorPx = { x: 0, y: 0 };
    this.errorNorm = { x: 0, y: 0 };
    this.errorDeg = { x: 0, y: 0 };
    this.panPid.reset();
    this.tiltPid.reset();

    this.bbox = null;
    this.bboxCenter = null;
    this.confidence = null;
    this.detections = [];

    this.occlusionRemaining = 0;
    this.lostFor = 0;
    this.detectionTime = 0;
    this.lossPan = 0;
    this.lossTilt = 0;

    this.autoTimer = 0;
    this.nextAutoInterval = this.drawAutoInterval();

    this.txCount = 0;
    this.rxCount = 0;
    this.busCount = 0;
    this.lastTx = '';
    this.lastRx = '';
    this.log = [];
    this.txTimer = 0;
    this.rxTimer = 0;
    this.lastTxLog = -1e9;
    this.lastRxLog = -1e9;
    this.lastBusLog = -1e9;

    this.history = [];
    this.histTimer = 0;

    this.frames = 0;
    this.trackingTime = 0;
    this.losses = 0;
    this.reacquisitions = 0;
    this.fps = 60;
    this.avgAbsErrorPx = 0;
    this.inferenceMs = this.sampleInference();

    this.updateLivePositions();
  }

  get panDeg(): number {
    return this.pan;
  }

  get tiltDeg(): number {
    return this.tilt;
  }

  // -------------------------------------------------------------------------
  // Internal helpers
  // -------------------------------------------------------------------------

  private drawAutoInterval(): number {
    return AUTO_LOSS_MIN + (AUTO_LOSS_MAX - AUTO_LOSS_MIN) * this.rng();
  }

  private sampleInference(): number {
    return this.config.mode === 'yolo' ? 6 + 5 * this.rng() : 1 + this.rng();
  }

  private updateLivePositions(): void {
    const t = this.time * this.config.targetSpeed;
    this.targetAz = primaryAzAt(t);
    this.targetEl = primaryElAt(t);
    this.decoyAz = decoyAzAt(t);
    this.decoyEl = decoyElAt(t);
  }

  /** Synthesise the per-frame detections for the current world/aim state. */
  private runDetection(): void {
    const pxPerDeg = FRAME_W / this.config.fovH;
    const mode: DetectionMode = this.config.mode;
    const occluded = this.occlusionRemaining > 0;
    const dets: Detection[] = [];

    if (!occluded) {
      const rPx = PRIMARY.radiusDeg * pxPerDeg;
      const projX = FRAME_CX + (this.targetAz - this.pan) * pxPerDeg;
      const projY = FRAME_CY - (this.targetEl - this.tilt) * pxPerDeg;

      const yolo = mode === 'yolo';
      const posJit = yolo ? 1.2 : 3.5;
      const sizeJit = yolo ? 0.9 : 2.6;
      const jx = (this.rng() * 2 - 1) * posJit;
      const jy = (this.rng() * 2 - 1) * posJit;
      const js = (this.rng() * 2 - 1) * sizeJit;
      const w = Math.max(2, 2 * rPx + js);
      const h = Math.max(2, 2 * rPx + js);
      const box: Box = { x: projX - w / 2 + jx, y: projY - h / 2 + jy, w, h };

      let conf: number;
      if (yolo) {
        conf =
          this.config.camera === 'webcam'
            ? 0.85 + 0.07 * this.rng()
            : 0.92 + 0.05 * this.rng();
      } else {
        conf = 0.78 + 0.08 * this.rng();
      }

      const cx = box.x + box.w / 2;
      const cy = box.y + box.h / 2;
      dets.push({
        id: `det-${PRIMARY.id}`,
        label: PRIMARY.label,
        confidence: conf,
        box,
        cx,
        cy,
        isTarget: true,
        source: mode,
      });
      this.bbox = { ...box };
      this.bboxCenter = { x: cx, y: cy };
      this.confidence = conf;
    } else {
      this.bbox = null;
      this.bboxCenter = null;
      this.confidence = null;
    }

    // Decoy cube: only the neural detector reports non-target classes.
    if (mode === 'yolo') {
      const rD = DECOY.radiusDeg * pxPerDeg;
      const dx = FRAME_CX + (this.decoyAz - this.pan) * pxPerDeg;
      const dy = FRAME_CY - (this.decoyEl - this.tilt) * pxPerDeg;
      const jx = (this.rng() * 2 - 1) * 0.9;
      const jy = (this.rng() * 2 - 1) * 0.9;
      const js = (this.rng() * 2 - 1) * 0.7;
      const w = Math.max(2, 2 * rD + js);
      const h = Math.max(2, 2 * rD + js);
      const box: Box = { x: dx - w / 2 + jx, y: dy - h / 2 + jy, w, h };
      const conf = 0.68 + 0.14 * this.rng();
      dets.push({
        id: `det-${DECOY.id}`,
        label: DECOY.label,
        confidence: conf,
        box,
        cx: box.x + box.w / 2,
        cy: box.y + box.h / 2,
        isTarget: false,
        source: 'yolo',
      });
    }

    this.detections = dets;
  }

  private pushLog(entry: SerialLogEntry): void {
    this.log.push(entry);
    if (this.log.length > MAX_LOG) {
      this.log.splice(0, this.log.length - MAX_LOG);
    }
  }

  private busPacketText(): string {
    const packet = (id: number, deg: number, vel: number, baseSpeed: number): string => {
      const counts = clamp(2048 + Math.round(deg / DEG_PER_COUNT), 0, 4095);
      const speed = clamp(Math.round(baseSpeed + 9 * Math.abs(vel)), 0, 1023);
      return `FF FF ${hex2(id)} 03 2A 00 ${hex2(counts)} ${hex2(counts >> 8)} ${hex2(speed)} ${hex2(speed >> 8)}`;
    };
    const panPkt = packet(1, this.pan, this.panVel, 90);
    const tiltPkt = packet(2, this.tilt, this.tiltVel, 70);
    return `${panPkt}  |  ${tiltPkt}`;
  }

  private updateSerial(h: number, enabled: boolean): void {
    this.txTimer += h;
    while (this.txTimer >= TX_PERIOD - 1e-9) {
      this.txTimer -= TX_PERIOD;
      const line = `P${fmt2(this.pan)},T${fmt2(this.tilt)},E${enabled ? 1 : 0}\n`;
      this.txCount += 1;
      this.lastTx = line;
      if (this.time - this.lastTxLog >= LOG_TX_MIN - 1e-9) {
        this.lastTxLog = this.time;
        this.pushLog({ t: this.time, dir: 'tx', text: line });
      }
      if (enabled) {
        this.busCount += 2;
        if (this.time - this.lastBusLog >= LOG_BUS_MIN - 1e-9) {
          this.lastBusLog = this.time;
          this.pushLog({ t: this.time, dir: 'bus', text: this.busPacketText() });
        }
      }
    }

    this.rxTimer += h;
    while (this.rxTimer >= RX_PERIOD - 1e-9) {
      this.rxTimer -= RX_PERIOD;
      const current = 0.28 + 0.018 * Math.abs(this.panVel) + 0.012 * Math.abs(this.tiltVel);
      const line = `OK,P${fmt2(this.pan)},T${fmt2(this.tilt)},V7.42,I${current.toFixed(2)}\n`;
      this.rxCount += 1;
      this.lastRx = line;
      if (this.time - this.lastRxLog >= LOG_RX_MIN - 1e-9) {
        this.lastRxLog = this.time;
        this.pushLog({ t: this.time, dir: 'rx', text: line });
      }
    }
  }

  private pushHistory(h: number): void {
    this.histTimer += h;
    if (this.histTimer >= HIST_PERIOD - 1e-9) {
      this.histTimer = Math.max(0, this.histTimer - HIST_PERIOD);
      this.history.push({
        t: this.time,
        errX: this.errorNorm.x,
        errY: this.errorNorm.y,
        pan: this.pan,
        tilt: this.tilt,
        panOut: this.panVel,
        tiltOut: this.tiltVel,
        targetAz: this.targetAz,
        targetEl: this.targetEl,
      });
      if (this.history.length > MAX_HISTORY) {
        this.history.splice(0, this.history.length - MAX_HISTORY);
      }
    }
  }
}
