/** Shared simulation contracts. Logical camera frame is always 640×360 (16:9). */
export const FRAME_W = 640;
export const FRAME_H = 360;

export type DetectionMode = 'yolo' | 'color';
export type TrackingState = 'tracking' | 'lost' | 'searching' | 'reacquiring';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Detection {
  id: string;
  label: string;
  confidence: number;
  box: Box;
  cx: number;
  cy: number;
  /** True for the primary target class the turret is allowed to engage. */
  isTarget: boolean;
  source: DetectionMode;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface SerialLogEntry {
  /** Simulation time in seconds. */
  t: number;
  dir: 'tx' | 'rx' | 'bus';
  text: string;
}

export interface SimHistoryPoint {
  t: number;
  errX: number; // normalised -1..1 (positive = target right of centre)
  errY: number; // normalised -1..1 (positive = target above centre)
  pan: number;
  tilt: number;
  panOut: number;
  tiltOut: number;
  targetAz: number;
  targetEl: number;
}

export interface PidSnapshot {
  panP: number;
  panI: number;
  panD: number;
  panOut: number;
  tiltP: number;
  tiltI: number;
  tiltD: number;
  tiltOut: number;
}

export interface SimSnapshot {
  time: number;
  /** Nominal simulation step length. */
  dt: number;
  frame: { w: number; h: number; fovH: number; pxPerDeg: number };
  state: TrackingState;
  paused: boolean;
  mode: DetectionMode;
  autoLoss: boolean;
  /** Pan/tilt camera aim in degrees (pan + = right, tilt + = up). */
  panDeg: number;
  tiltDeg: number;
  panVel: number;
  tiltVel: number;
  /** Signed pixel error: target bbox centre minus frame centre. 0,0 = perfectly centred. */
  errorPx: Vec2;
  /** Normalised error [-1..1] in image space (+x right, +y up). */
  errorNorm: Vec2;
  /** Angular error in degrees (+x target is to the right, +y target is above aim). */
  errorDeg: Vec2;
  pid: PidSnapshot;
  pidGains: { kp: number; ki: number; kd: number };
  bbox: Box | null;
  bboxCenter: Vec2 | null;
  confidence: number | null;
  detections: Detection[];
  target: {
    id: string;
    label: string;
    /** Live angular position relative to turret forward (for camera-view projection). */
    az: number;
    el: number;
    visible: boolean;
    occluded: boolean;
    color: string;
    radiusDeg: number;
  };
  decoy: {
    id: string;
    label: string;
    az: number;
    el: number;
    visible: boolean;
    color: string;
    radiusDeg: number;
  };
  /** Seconds since target was first missed in the current loss (0 while tracking). */
  lostFor: number;
  /** Seconds of occlusion remaining (0 when visible). */
  occludedRemaining: number;
  serial: {
    txCount: number;
    rxCount: number;
    busCount: number;
    lastTx: string;
    lastRx: string;
    log: SerialLogEntry[];
    baudHost: number;
    baudBus: number;
  };
  history: SimHistoryPoint[];
  stats: {
    uptime: number;
    trackingTime: number;
    frames: number;
    losses: number;
    reacquisitions: number;
    inferenceMs: number;
    fps: number;
    targetPx: number;
    avgAbsErrorPx: number;
    linkOk: boolean;
  };
  /** Short status description for the HUD. */
  message: string;
}

export interface SimConfig {
  mode: DetectionMode;
  autoLoss: boolean;
  paused: boolean;
  /** Horizontal field of view at the current lens setting. */
  fovH: number;
  /** 'zoom' narrow-angle lens, 'webcam' wide-angle webcam. */
  camera: 'zoom' | 'webcam';
  /** Multiplier on target trajectory speed (0.5 = slow, 1 = normal, 1.5 = fast). */
  targetSpeed: number;
}
