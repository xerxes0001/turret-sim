/**
 * Small, robust PID controller used for the turret pan/tilt axes.
 *
 * Input:  pixel error (px)
 * Output: angular velocity command (deg/s), clamped to ±outLimit
 *
 * Features: derivative low-pass filter (derivativeTau), conditional-integration
 * anti-windup + integral clamp, dead-band on the proportional term, and
 * dt sanitisation so bad frame timings can never poison the state.
 */
export interface PidTerms {
  p: number;
  i: number;
  d: number;
  out: number;
}

export interface PidOptions {
  kp: number;
  ki: number;
  kd: number;
  /** Symmetric output clamp (± outLimit), in output units (deg/s). */
  outLimit?: number;
  /** Symmetric clamp on the integral accumulator (error · seconds). */
  integralLimit?: number;
  /** Derivative low-pass filter time constant (seconds). */
  derivativeTau?: number;
  /** Dead-band on the proportional term (error units, px). */
  deadband?: number;
}

const MIN_DT = 0.0005;
const MAX_DT = 0.1;

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class PID {
  private readonly kp: number;
  private readonly ki: number;
  private readonly kd: number;
  private readonly outLimit: number;
  private readonly integralLimit: number;
  private readonly derivativeTau: number;
  private readonly deadband: number;

  private integral = 0;
  private derivative = 0;
  private prevError: number | null = null;
  private terms: PidTerms = { p: 0, i: 0, d: 0, out: 0 };

  constructor(opts: Partial<PidOptions> = {}) {
    this.kp = finiteOr(opts.kp, 0);
    this.ki = finiteOr(opts.ki, 0);
    this.kd = finiteOr(opts.kd, 0);
    this.outLimit = Math.abs(finiteOr(opts.outLimit, Number.POSITIVE_INFINITY));
    this.integralLimit = Math.abs(finiteOr(opts.integralLimit, Number.POSITIVE_INFINITY));
    this.derivativeTau = Math.max(0, finiteOr(opts.derivativeTau, 0.045));
    this.deadband = Math.abs(finiteOr(opts.deadband, 0));
  }

  /**
   * Advance the controller by `dt` seconds for the given `error`.
   * Returns the clamped output. Robust to non-finite / non-positive dt or error.
   */
  update(error: number, dt: number): number {
    const h = Number.isFinite(dt) ? clamp(dt, MIN_DT, MAX_DT) : MIN_DT;
    const e = Number.isFinite(error) ? error : 0;

    // Proportional term with dead-band: tiny errors produce no P push.
    const inDeadband = Math.abs(e) <= this.deadband;
    const p = inDeadband ? 0 : this.kp * e;

    // Filtered derivative; first sample after reset initialises memory (no kick).
    if (this.prevError === null) {
      this.prevError = e;
      this.derivative = 0;
    } else {
      const raw = (e - this.prevError) / h;
      const alpha = h / (this.derivativeTau + h);
      this.derivative += (raw - this.derivative) * alpha;
      this.prevError = e;
    }
    const d = this.kd * this.derivative;

    // Integral term with clamping and conditional-integration anti-windup.
    const prevIntegral = this.integral;
    let integral = prevIntegral;
    // If the previous output was saturated and the error has now reversed,
    // drop the stored windup so the controller answers the reverse error at once.
    if (
      Number.isFinite(this.outLimit) &&
      ((this.terms.out >= this.outLimit - 1e-9 && e < 0) || (this.terms.out <= -this.outLimit + 1e-9 && e > 0))
    ) {
      integral = 0;
    }
    if (!inDeadband) {
      integral = clamp(integral + e * h, -this.integralLimit, this.integralLimit);
    }
    let i = this.ki * integral;
    let out = p + i + d;

    if (Number.isFinite(this.outLimit)) {
      const pushingFurther =
        (out > this.outLimit && e > 0) || (out < -this.outLimit && e < 0);
      if (pushingFurther && this.ki !== 0) {
        // Do not wind the integrator up while the output is saturated.
        integral = prevIntegral;
        i = this.ki * integral;
        out = p + i + d;
      }
      out = clamp(out, -this.outLimit, this.outLimit);
    }

    this.integral = integral;
    this.terms = { p, i, d, out };
    return out;
  }

  /** Clear all controller memory (integral, derivative filter, last terms). */
  reset(): void {
    this.integral = 0;
    this.derivative = 0;
    this.prevError = null;
    this.terms = { p: 0, i: 0, d: 0, out: 0 };
  }

  /** Current P/I/D contributions and last output (fresh object). */
  getTerms(): PidTerms {
    return { ...this.terms };
  }
}
