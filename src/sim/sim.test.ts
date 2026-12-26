import { describe, expect, it } from 'vitest';
import {
  CAMERA_FOV,
  DEFAULT_SIM_CONFIG,
  FRAME_H,
  FRAME_W,
  PID,
  PID_GAINS,
  TrackingSim,
  drawCameraView,
  renderCameraView,
} from './index';
import type { SimSnapshot } from './index';

const DT = 1 / 60;

function runFor(sim: TrackingSim, seconds: number, dt = DT, onStep?: (s: SimSnapshot, i: number) => void): SimSnapshot {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) {
    sim.step(dt);
    if (onStep) onStep(sim.snapshot(), i);
  }
  return sim.snapshot();
}

// ---------------------------------------------------------------------------
// PID
// ---------------------------------------------------------------------------

describe('PID controller', () => {
  it('responds in the right direction and clamps output to ±outLimit', () => {
    const pid = new PID({ kp: 0.5, ki: 0, kd: 0, outLimit: 10, deadband: 0 });
    const out = pid.update(100, DT);
    expect(out).toBe(10);
    const terms = pid.getTerms();
    expect(terms.out).toBe(10);
    expect(terms.p).toBeCloseTo(50, 6);
    expect(terms.i).toBe(0);
    expect(terms.d).toBe(0);

    const neg = new PID({ kp: 0.5, ki: 0, kd: 0, outLimit: 10, deadband: 0 });
    expect(neg.update(-100, DT)).toBe(-10);

    const small = new PID({ kp: 0.5, ki: 0, kd: 0, outLimit: 10, deadband: 0 });
    expect(small.update(4, DT)).toBeCloseTo(2, 6);
    expect(small.update(-4, DT)).toBeCloseTo(-2, 6);
  });

  it('applies the dead-band to the proportional term only and prevents chatter', () => {
    const pid = new PID({ kp: 2, ki: 0.5, kd: 0, outLimit: 50, deadband: 1, integralLimit: 10 });
    for (let i = 0; i < 30; i++) {
      expect(pid.update(0.5, DT)).toBe(0);
    }
    const terms = pid.getTerms();
    expect(terms.p).toBe(0);
    expect(terms.i).toBe(0);
    expect(terms.out).toBe(0);

    const out = pid.update(3, DT); // outside dead-band: P = 6
    expect(out).toBeGreaterThan(5.5);
    expect(pid.getTerms().p).toBeCloseTo(6, 6);
  });

  it('derivative term is filtered (low-pass) and decays on constant error', () => {
    const pid = new PID({ kp: 0, ki: 0, kd: 1, outLimit: 1e6, derivativeTau: 0.045 });
    pid.update(0, DT); // initialise derivative memory
    const first = pid.update(10, DT);
    const rawDerivative = 10 / DT; // 600 px/s unfiltered
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(rawDerivative * 0.5); // filtered well below raw
    let last = first;
    for (let i = 0; i < 40; i++) last = pid.update(10, DT);
    expect(Math.abs(last)).toBeLessThan(1); // decays on constant error
    // decreasing error → negative derivative
    const down = pid.update(0, DT);
    expect(down).toBeLessThan(0);
  });

  it('anti-windup: integral is clamped and freezes while the output is saturated', () => {
    const pid = new PID({ kp: 1, ki: 1, kd: 0, outLimit: 10, integralLimit: 100 });
    for (let i = 0; i < 200; i++) {
      expect(pid.update(100, DT)).toBe(10);
    }
    expect(pid.getTerms().i).toBe(0); // P alone saturates → integrator never winds up
    const reverse = pid.update(-1, DT);
    expect(reverse).toBeLessThan(0); // no windup lag: immediately responds to reversed error

    // Integral clamp when output is not saturated.
    const clampPid = new PID({ kp: 0, ki: 1, kd: 0, outLimit: 100, integralLimit: 2 });
    let out = 0;
    for (let i = 0; i < 400; i++) out = clampPid.update(1, DT);
    expect(out).toBeCloseTo(2, 6);
    expect(clampPid.getTerms().i).toBeCloseTo(2, 6);

    // Conditional integration stops once the integral alone pushes into saturation.
    const satPid = new PID({ kp: 0, ki: 1, kd: 0, outLimit: 1.5, integralLimit: 10 });
    for (let i = 0; i < 500; i++) out = satPid.update(1, DT);
    expect(out).toBeCloseTo(1.5, 6);
    expect(satPid.getTerms().i).toBeLessThanOrEqual(1.6);
    const after = satPid.update(-1, DT);
    expect(after).toBeLessThan(0);
  });

  it('reset clears integral, derivative memory and terms', () => {
    const pid = new PID({ kp: 0.5, ki: 1, kd: 0.5, outLimit: 100, integralLimit: 50, derivativeTau: 0.05 });
    for (let i = 0; i < 60; i++) pid.update(5, DT);
    expect(pid.getTerms().i).toBeGreaterThan(1);
    expect(pid.getTerms().out).toBeGreaterThan(1);
    pid.reset();
    expect(pid.getTerms()).toEqual({ p: 0, i: 0, d: 0, out: 0 });
    const out = pid.update(0, DT);
    expect(out).toBe(0);
    expect(pid.getTerms()).toEqual({ p: 0, i: 0, d: 0, out: 0 });
    // integral restarts from zero (no leftover windup)
    expect(pid.update(1, DT)).toBeCloseTo(0.5 + 1 * DT + 0.5 * (1 / DT) * (DT / (0.05 + DT)), 4);
  });

  it('is robust to dt <= 0, NaN and huge dt', () => {
    const pOnly = new PID({ kp: 2, ki: 0, kd: 0, outLimit: 100 });
    expect(pOnly.update(5, 0)).toBe(10);
    expect(pOnly.update(5, -3)).toBe(10);
    expect(pOnly.update(5, Number.NaN)).toBe(10);
    expect(pOnly.update(Number.NaN, DT)).toBe(0);
    expect(pOnly.update(Infinity, DT)).toBe(0);
    expect(pOnly.update(1e9, DT)).toBe(100);

    // dt clamps to [0.0005, 0.1]: derivative with dt=10 equals derivative with dt=0.1
    const mk = (): PID => new PID({ kp: 0, ki: 0, kd: 1, outLimit: 1e6, derivativeTau: 0 });
    const a = mk();
    a.update(0, 0.1);
    const outA = a.update(10, 10);
    const b = mk();
    b.update(0, 0.1);
    const outB = b.update(10, 0.1);
    expect(Number.isFinite(outA)).toBe(true);
    expect(outA).toBeCloseTo(outB, 6);

    // dt <= 0 clamps to the minimum positive step (integral still finite & tiny)
    const i1 = new PID({ kp: 0, ki: 1, kd: 0, outLimit: 100, integralLimit: 100 });
    const o0 = i1.update(1, 0);
    const i2 = new PID({ kp: 0, ki: 1, kd: 0, outLimit: 100, integralLimit: 100 });
    const oMin = i2.update(1, 0.0005);
    expect(o0).toBeCloseTo(oMin, 9);
    expect(o0).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// TrackingSim — defaults, initial state, lock-on
// ---------------------------------------------------------------------------

describe('TrackingSim basics and lock-on', () => {
  it('exposes the documented default configuration and gain constants', () => {
    expect(DEFAULT_SIM_CONFIG).toEqual({
      mode: 'yolo',
      autoLoss: true,
      paused: false,
      fovH: 50,
      camera: 'zoom',
      targetSpeed: 1,
    });
    expect(CAMERA_FOV).toEqual({ zoom: 50, webcam: 78 });
    expect(PID_GAINS.kp).toBeGreaterThan(0);
    expect(PID_GAINS.ki).toBeGreaterThan(0);
    expect(PID_GAINS.kd).toBeGreaterThan(0);
    expect(FRAME_W).toBe(640);
    expect(FRAME_H).toBe(360);
  });

  it('starts paused=false, searching, with the primary target noticeably off-centre', () => {
    const sim = new TrackingSim();
    const s = sim.snapshot();
    expect(s.time).toBe(0);
    expect(s.paused).toBe(false);
    expect(s.mode).toBe('yolo');
    expect(s.autoLoss).toBe(true);
    expect(s.state).toBe('searching');
    expect(s.frame).toEqual({ w: 640, h: 360, fovH: 50, pxPerDeg: 12.8 });
    expect(s.pidGains).toEqual(PID_GAINS);
    expect(s.panDeg).toBe(0);
    expect(s.tiltDeg).toBe(0);
    expect(s.errorPx).toEqual({ x: 0, y: 0 });
    expect(s.history).toEqual([]);
    expect(s.serial.log).toEqual([]);

    // Primary target: foam_ball, orange, radius 2.15°, starts right + up of centre.
    expect(s.target.id).toBe('foam_ball');
    expect(s.target.label).toBe('foam_ball');
    expect(s.target.color).toBe('#ff8a1f');
    expect(s.target.radiusDeg).toBe(2.15);
    expect(s.target.az).toBeGreaterThan(9);
    expect(s.target.az).toBeLessThan(13);
    expect(s.target.el).toBeGreaterThan(4);
    expect(s.target.el).toBeLessThan(6);
    expect(s.target.visible).toBe(true);
    expect(s.target.occluded).toBe(false);

    // Projected start position is well off-centre.
    const projX = 320 + (s.target.az - s.panDeg) * s.frame.pxPerDeg;
    const projY = 180 - (s.target.el - s.tiltDeg) * s.frame.pxPerDeg;
    expect(projX - 320).toBeGreaterThan(110);
    expect(180 - projY).toBeGreaterThan(50);

    // Decoy cube: blue, radius 1.7°, different path.
    expect(s.decoy.id).toBe('decoy_cube');
    expect(s.decoy.label).toBe('decoy_cube');
    expect(s.decoy.color).toBe('#2f8fff');
    expect(s.decoy.radiusDeg).toBe(1.7);
    expect(s.decoy.az).toBeGreaterThan(12);
    expect(s.decoy.az).toBeLessThan(18);
    expect(s.decoy.el).toBeGreaterThan(5);
    expect(s.decoy.el).toBeLessThan(8);
    expect(Math.abs(s.decoy.az - s.target.az)).toBeGreaterThan(2);

    expect(s.stats.targetPx).toBeCloseTo(2 * 2.15 * 12.8, 6);
    expect(s.stats.fps).toBeCloseTo(60, 6);
    expect(s.stats.linkOk).toBe(true);
    expect(s.message).toBe('SEARCHING — SWEEP');
    expect(sim.panDeg).toBe(s.panDeg);
    expect(sim.tiltDeg).toBe(s.tiltDeg);
  });

  it('detects the primary on the first step (reacquiring) and reaches tracking after ~0.25 s', () => {
    const sim = new TrackingSim({ autoLoss: false });
    sim.step(DT);
    let s = sim.snapshot();
    expect(s.state).toBe('reacquiring');
    expect(s.message).toBe('REACQUIRING…');
    expect(s.bbox).not.toBeNull();
    expect(s.bboxCenter).not.toBeNull();
    expect(s.confidence).not.toBeNull();
    expect(s.confidence!).toBeGreaterThanOrEqual(0.92);
    expect(s.confidence!).toBeLessThanOrEqual(0.97);
    expect(s.errorPx.x).toBeGreaterThan(100);
    expect(s.errorPx.y).toBeGreaterThan(40);
    // bbox centre is consistent with bbox and error
    expect(s.bboxCenter!.x).toBeCloseTo(s.bbox!.x + s.bbox!.w / 2, 9);
    expect(s.bboxCenter!.y).toBeCloseTo(s.bbox!.y + s.bbox!.h / 2, 9);
    expect(s.errorPx.x).toBeCloseTo(s.bboxCenter!.x - 320, 9);
    expect(s.errorPx.y).toBeCloseTo(180 - s.bboxCenter!.y, 9);
    expect(s.errorNorm.x).toBeCloseTo(s.errorPx.x / 320, 9);
    expect(s.errorNorm.y).toBeCloseTo(s.errorPx.y / 180, 9);
    expect(s.errorDeg.x).toBeCloseTo(s.errorPx.x / 12.8, 9);

    // Primary detection first, decoy second; decoy is non-target.
    expect(s.detections.length).toBe(2);
    expect(s.detections[0].isTarget).toBe(true);
    expect(s.detections[0].label).toBe('foam_ball');
    expect(s.detections[0].source).toBe('yolo');
    expect(s.detections[0].id).toBeTruthy();
    expect(s.detections[1].isTarget).toBe(false);
    expect(s.detections[1].label).toBe('decoy_cube');
    expect(s.detections[1].source).toBe('yolo');
    expect(s.detections[1].confidence).toBeGreaterThanOrEqual(0.68);
    expect(s.detections[1].confidence).toBeLessThanOrEqual(0.82);

    // Aim moved toward the target (+az, +el) on the very first step.
    expect(s.panDeg).toBeGreaterThan(0);
    expect(s.tiltDeg).toBeGreaterThan(0);
    expect(s.panVel).toBeGreaterThan(0);
    expect(s.tiltVel).toBeGreaterThan(0);

    // Still reacquiring after 10 steps, tracking by step 16.
    for (let i = 0; i < 9; i++) sim.step(DT);
    expect(sim.snapshot().state).toBe('reacquiring');
    for (let i = 0; i < 6; i++) sim.step(DT);
    s = sim.snapshot();
    expect(s.state).toBe('tracking');
    expect(s.message).toBe('LOCK · foam_ball');
    expect(s.stats.reacquisitions).toBe(1);
  });

  it('converges smoothly from the initial offset and follows with a small residual error', () => {
    const sim = new TrackingSim({ autoLoss: false });
    let sumAbsX = 0;
    let sumAbsY = 0;
    let n = 0;
    let prevPan = 0;
    let prevTilt = 0;
    let maxAbsStepPan = 0;
    let at3s: SimSnapshot | null = null;

    for (let i = 0; i < 300; i++) {
      sim.step(DT);
      const s = sim.snapshot();
      // smooth, limited velocity: per-step aim change is bounded by the PID output limits
      maxAbsStepPan = Math.max(maxAbsStepPan, Math.abs(s.panDeg - prevPan));
      expect(Math.abs(s.panDeg - prevPan)).toBeLessThanOrEqual(40 * DT + 1e-9);
      expect(Math.abs(s.tiltDeg - prevTilt)).toBeLessThanOrEqual(26 * DT + 1e-9);
      prevPan = s.panDeg;
      prevTilt = s.tiltDeg;
      // always within mechanical limits
      expect(s.panDeg).toBeGreaterThanOrEqual(-80);
      expect(s.panDeg).toBeLessThanOrEqual(80);
      expect(s.tiltDeg).toBeGreaterThanOrEqual(-20);
      expect(s.tiltDeg).toBeLessThanOrEqual(35);
      expect(Number.isFinite(s.errorPx.x)).toBe(true);
      expect(s.panVel).toBeCloseTo(s.pid.panOut, 9);
      expect(s.tiltVel).toBeCloseTo(s.pid.tiltOut, 9);
      if (i === 179) at3s = s; // t = 3.0 s
      if (s.time >= 3 && s.state === 'tracking') {
        sumAbsX += Math.abs(s.errorPx.x);
        sumAbsY += Math.abs(s.errorPx.y);
        n++;
      }
    }
    expect(at3s).not.toBeNull();
    expect(at3s!.state).toBe('tracking');
    // After 3 s the aim has moved a long way toward the target's region.
    expect(at3s!.panDeg).toBeGreaterThan(3);
    expect(at3s!.tiltDeg).toBeGreaterThan(1);
    expect(at3s!.stats.trackingTime).toBeGreaterThan(2.5);
    expect(maxAbsStepPan).toBeLessThanOrEqual(40 * DT + 1e-9);
    expect(n).toBeGreaterThan(110); // tracking essentially all of the last 2 s
    expect(sumAbsX / n).toBeLessThan(60);
    expect(sumAbsY / n).toBeLessThan(50);
    // In fact tuned to be much tighter than the requirement.
    expect(sumAbsX / n).toBeLessThan(25);
    expect(sumAbsY / n).toBeLessThan(20);

    const end = sim.snapshot();
    expect(end.state).toBe('tracking');
    expect(end.stats.losses).toBe(0);
    expect(end.stats.avgAbsErrorPx).toBeLessThan(30);
    expect(Math.abs(end.panDeg)).toBeLessThan(80);
  });

  it('keeps the 60 s trajectories inside the stated angular bounds at speed 1 and 1.5', () => {
    for (const speed of [1, 1.5]) {
      const sim = new TrackingSim({ autoLoss: false, targetSpeed: speed });
      let minAz = Infinity;
      let maxAz = -Infinity;
      let minEl = Infinity;
      let maxEl = -Infinity;
      let dMinAz = Infinity;
      let dMaxAz = -Infinity;
      let dMinEl = Infinity;
      let dMaxEl = -Infinity;
      let maxSep = 0;
      for (let i = 0; i < 3600; i++) {
        sim.step(DT);
        const s = sim.snapshot();
        minAz = Math.min(minAz, s.target.az);
        maxAz = Math.max(maxAz, s.target.az);
        minEl = Math.min(minEl, s.target.el);
        maxEl = Math.max(maxEl, s.target.el);
        dMinAz = Math.min(dMinAz, s.decoy.az);
        dMaxAz = Math.max(dMaxAz, s.decoy.az);
        dMinEl = Math.min(dMinEl, s.decoy.el);
        dMaxEl = Math.max(dMaxEl, s.decoy.el);
        maxSep = Math.max(maxSep, Math.abs(s.target.az - s.decoy.az) + Math.abs(s.target.el - s.decoy.el));
        expect(s.target.id).not.toBe(s.decoy.id);
        // Allow the initial ~0.25 s re-acquisition window before demanding lock.
        if (s.time > 0.3) expect(s.state).toBe('tracking');
      }
      // Primary inside ±19° / ±9° and actually traverses most of that range.
      expect(minAz).toBeGreaterThanOrEqual(-19 - 1e-9);
      expect(maxAz).toBeLessThanOrEqual(19 + 1e-9);
      expect(minEl).toBeGreaterThanOrEqual(-9 - 1e-9);
      expect(maxEl).toBeLessThanOrEqual(9 + 1e-9);
      expect(maxAz).toBeGreaterThan(15);
      expect(minAz).toBeLessThan(-15);
      expect(maxEl).toBeGreaterThan(7);
      expect(minEl).toBeLessThan(-7);
      // Decoy inside ±21° / ±9°.
      expect(dMinAz).toBeGreaterThanOrEqual(-21 - 1e-9);
      expect(dMaxAz).toBeLessThanOrEqual(21 + 1e-9);
      expect(dMinEl).toBeGreaterThanOrEqual(-9 - 1e-9);
      expect(dMaxEl).toBeLessThanOrEqual(9 + 1e-9);
      // Paths are genuinely different.
      expect(maxSep).toBeGreaterThan(12);
    }
  });

  it('scales target motion with targetSpeed', () => {
    const slow = new TrackingSim({ autoLoss: false, targetSpeed: 0.5 });
    const fast = new TrackingSim({ autoLoss: false, targetSpeed: 1.5 });
    runFor(slow, 2);
    runFor(fast, 2);
    const a = slow.snapshot().target;
    const b = fast.snapshot().target;
    expect(a.az).not.toBeCloseTo(b.az, 1);
    expect(Math.abs(b.az - a.az) + Math.abs(b.el - a.el)).toBeGreaterThan(3);
  });
});

// ---------------------------------------------------------------------------
// Occlusion / target loss state machine
// ---------------------------------------------------------------------------

describe('TrackingSim occlusion and loss handling', () => {
  it('triggerOcclusion sets/extends the remaining time with max()', () => {
    const sim = new TrackingSim({ autoLoss: false });
    sim.step(DT);
    sim.triggerOcclusion(1.0);
    expect(sim.snapshot().occludedRemaining).toBeCloseTo(1.0, 9);
    expect(sim.snapshot().target.occluded).toBe(true);
    expect(sim.snapshot().target.visible).toBe(false);
    sim.triggerOcclusion(1.5);
    expect(sim.snapshot().occludedRemaining).toBeCloseTo(1.5, 9);
    sim.triggerOcclusion(0.5);
    expect(sim.snapshot().occludedRemaining).toBeCloseTo(1.5, 9);
    // default is 3 s
    const sim2 = new TrackingSim({ autoLoss: false });
    sim2.triggerOcclusion();
    expect(sim2.snapshot().occludedRemaining).toBeCloseTo(3.0, 9);
  });

  it('holds → sweeps → reacquires → re-locks on a 2 s occlusion, with serial E=0 while lost', () => {
    const sim = new TrackingSim({ autoLoss: false });
    const pre = runFor(sim, 4);
    expect(pre.state).toBe('tracking');
    expect(pre.stats.losses).toBe(0);
    expect(pre.stats.reacquisitions).toBe(1);
    const panBefore = pre.panDeg;
    const tiltBefore = pre.tiltDeg;

    sim.triggerOcclusion(2.0);
    const triggerTime = sim.snapshot().time;
    expect(triggerTime).toBeCloseTo(4, 6);

    let firstLost: SimSnapshot | null = null;
    let firstSearch: SimSnapshot | null = null;
    let firstReacquire: SimSnapshot | null = null;
    let recoveryTracking: SimSnapshot | null = null;
    let lossPan = NaN;
    let lossTilt = NaN;
    let sawBboxDuringLoss = false;
    let sawTargetDetDuringLoss = false;
    let lostPanMoved = 0;
    let maxSweepPanOff = 0;
    let maxSweepTiltOff = 0;
    let busAtLossStart = -1;
    let busChangedDuringLoss = false;
    let txAtLossStart = -1;
    let txGrewDuringLoss = false;
    let sawE0DuringLost = false;
    let sawNonZeroErrorDuringLoss = false;
    let sawVelDuringLost = false;
    let modesSeen = new Set<string>();

    for (let i = 0; i < 300; i++) {
      sim.step(DT);
      const s = sim.snapshot();
      const t = s.time;
      modesSeen.add(s.state);
      if (s.state === 'lost' || s.state === 'searching') {
        // primary is gone from detections and boxes are cleared
        if (s.bbox !== null || s.bboxCenter !== null || s.confidence !== null) sawBboxDuringLoss = true;
        if (s.detections.some((d) => d.isTarget || d.label === 'foam_ball')) sawTargetDetDuringLoss = true;
        if (s.errorPx.x !== 0 || s.errorPx.y !== 0 || s.errorNorm.x !== 0 || s.errorDeg.y !== 0) {
          sawNonZeroErrorDuringLoss = true;
        }
        // decoy still reported by YOLO even though primary is hidden
        expect(s.detections.some((d) => !d.isTarget && d.label === 'decoy_cube')).toBe(true);
        // serial keeps streaming frames but with E0
        if (busAtLossStart < 0) {
          busAtLossStart = s.serial.busCount;
          txAtLossStart = s.serial.txCount;
        }
        if (s.serial.busCount !== busAtLossStart) busChangedDuringLoss = true;
        if (s.serial.txCount > txAtLossStart) txGrewDuringLoss = true;
        if (s.serial.lastTx.endsWith(',E0\n')) sawE0DuringLost = true;
      }
      if (s.state === 'lost') {
        if (!firstLost) {
          firstLost = s;
          lossPan = s.panDeg;
          lossTilt = s.tiltDeg;
          // entering loss from tracking does not move the aim on that step
          expect(s.panDeg).toBeCloseTo(panBefore, 9);
          expect(s.tiltDeg).toBeCloseTo(tiltBefore, 9);
        }
        // hold aim: pan/tilt frozen, velocities zero
        expect(s.panDeg).toBe(lossPan);
        expect(s.tiltDeg).toBe(lossTilt);
        if (s.panVel !== 0 || s.tiltVel !== 0) sawVelDuringLost = true;
        lostPanMoved = Math.max(lostPanMoved, Math.abs(s.panDeg - lossPan));
      }
      if (s.state === 'searching') {
        if (!firstSearch) firstSearch = s;
        expect(s.lostFor).toBeGreaterThanOrEqual(0.9 - 1e-9);
        maxSweepPanOff = Math.max(maxSweepPanOff, Math.abs(s.panDeg - lossPan));
        maxSweepTiltOff = Math.max(maxSweepTiltOff, Math.abs(s.tiltDeg - lossTilt));
      }
      if (s.state === 'reacquiring' && !firstReacquire && firstLost) {
        firstReacquire = s;
        expect(s.bbox).not.toBeNull();
        expect(s.detections.some((d) => d.isTarget)).toBe(true);
        expect(s.occludedRemaining).toBe(0);
        expect(s.target.visible).toBe(true);
        // PID immediately drives toward the target again
        expect(s.errorPx.x).not.toBe(0);
      }
      if (firstReacquire && s.state === 'tracking' && !recoveryTracking) {
        recoveryTracking = s;
      }
    }

    expect(modesSeen.has('reacquiring')).toBe(true);
    expect(modesSeen.has('tracking')).toBe(true);
    expect(modesSeen.has('lost')).toBe(true);
    expect(modesSeen.has('searching')).toBe(true);

    // lost happens quickly, searching only after ~0.9 s of target loss
    expect(firstLost).not.toBeNull();
    expect(firstLost!.time - triggerTime).toBeGreaterThan(0);
    expect(firstLost!.time - triggerTime).toBeLessThan(0.1);
    expect(firstLost!.message).toBe('TARGET LOST — HOLDING');
    expect(firstSearch).not.toBeNull();
    expect(firstSearch!.time - triggerTime).toBeGreaterThan(0.9);
    expect(firstSearch!.time - triggerTime).toBeLessThan(1.05);
    expect(firstSearch!.message).toBe('SEARCHING — SWEEP');

    expect(sawBboxDuringLoss).toBe(false);
    expect(sawTargetDetDuringLoss).toBe(false);
    expect(sawNonZeroErrorDuringLoss).toBe(false);
    expect(sawVelDuringLost).toBe(false);
    expect(lostPanMoved).toBe(0);
    expect(maxSweepPanOff).toBeGreaterThan(1); // sweep actually moves
    expect(maxSweepPanOff).toBeLessThanOrEqual(8 + 1e-6);
    expect(maxSweepTiltOff).toBeLessThanOrEqual(3 + 1e-6);
    expect(busChangedDuringLoss).toBe(false);
    expect(txGrewDuringLoss).toBe(true);
    expect(sawE0DuringLost).toBe(true);

    // Occlusion expires at ~2.0 s → reacquiring immediately, tracking ~0.25 s later
    expect(firstReacquire).not.toBeNull();
    expect(firstReacquire!.time - triggerTime).toBeGreaterThan(1.95);
    expect(firstReacquire!.time - triggerTime).toBeLessThan(2.15);
    expect(firstReacquire!.message).toBe('REACQUIRING…');
    expect(recoveryTracking).not.toBeNull();
    expect(recoveryTracking!.time - firstReacquire!.time).toBeGreaterThanOrEqual(0.23);
    expect(recoveryTracking!.time - firstReacquire!.time).toBeLessThan(0.35);
    expect(recoveryTracking!.stats.losses).toBe(1);
    expect(recoveryTracking!.stats.reacquisitions).toBeGreaterThanOrEqual(2);

    // Error shrinks again after re-lock.
    const end = sim.snapshot();
    expect(end.state).toBe('tracking');
    expect(end.stats.losses).toBe(1);
    expect(end.stats.reacquisitions).toBeGreaterThanOrEqual(2);
    expect(end.bbox).not.toBeNull();
    expect(end.target.occluded).toBe(false);
    expect(end.occludedRemaining).toBe(0);
    expect(Math.abs(end.errorPx.x)).toBeLessThan(30);
    expect(Math.abs(end.errorPx.y)).toBeLessThan(25);
    expect(end.message).toBe('LOCK · foam_ball');
    expect(end.serial.lastTx.endsWith(',E1\n')).toBe(true);
  });

  it('reports no primary detection while occluded in colour mode too, with no decoy', () => {
    const sim = new TrackingSim({ autoLoss: false, mode: 'color' });
    runFor(sim, 2);
    sim.triggerOcclusion(1.5);
    let s = runFor(sim, 0.2);
    expect(s.state).toBe('lost');
    expect(s.detections).toEqual([]);
    expect(s.bbox).toBeNull();
    expect(s.bboxCenter).toBeNull();
    expect(s.confidence).toBeNull();
    expect(s.message).toBe('TARGET LOST — HOLDING');
    s = runFor(sim, 1.0);
    expect(s.state).toBe('searching');
    s = runFor(sim, 1.0);
    expect(s.state === 'reacquiring' || s.state === 'tracking').toBe(true);
    expect(s.detections.length).toBe(1);
    expect(s.detections[0].label).toBe('foam_ball');
    expect(s.detections[0].source).toBe('color');
  });
});

// __TESTS_PART2__
