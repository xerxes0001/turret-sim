import type { ReactNode } from 'react';
import type { TrackingState } from '../sim/types';
import { TIER_LABEL, type Tier } from '../config/hardware';

const TIER_CLASS: Record<Tier, string> = {
  recommended: 'rec',
  alternative: 'alt',
  reference: 'ref',
};

export function TierChip({ tier, label, short }: { tier?: Tier; label?: string; short?: boolean }) {
  if (!tier) return null;
  const text = label ?? (short
    ? tier === 'recommended'
      ? 'Recommended'
      : tier === 'alternative'
        ? 'Alternative'
        : 'Reference'
    : TIER_LABEL[tier]);
  return (
    <span className={`tier tier-${TIER_CLASS[tier]}`}>
      {tier === 'recommended' && <span className="tier-dot" aria-hidden="true" />}
      {text}
    </span>
  );
}

export const STATE_META: Record<TrackingState, { label: string; tone: string; blurb: string }> = {
  tracking: {
    label: 'TRACKING LOCK',
    tone: 'ok',
    blurb: 'Target locked — PID drives image error to centre.',
  },
  lost: {
    label: 'TARGET LOST',
    tone: 'bad',
    blurb: 'No lock — holding aim while the miss counter runs.',
  },
  searching: {
    label: 'SEARCHING',
    tone: 'warn',
    blurb: 'Sweeping pan / tilt to re-find the foam-ball target.',
  },
  reacquiring: {
    label: 'REACQUIRING',
    tone: 'info',
    blurb: 'Candidate detection found — confirming the lock.',
  },
};

export function fmtSigned(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return '—';
  const v = Math.abs(n).toFixed(digits);
  return `${n < 0 ? '−' : '+'}${v}`;
}

export function fmtNum(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(digits).replace('-', '−');
}

export function fmtMs(ms: number): string {
  if (!Number.isFinite(ms)) return '—';
  return ms >= 100 ? `${Math.round(ms)} ms` : `${ms.toFixed(1)} ms`;
}

export function fmtClock(t: number): string {
  const s = Math.max(0, t);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  const cs = Math.floor((s - Math.floor(s)) * 100);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="section-label">
      <span>{children}</span>
      {right ? <span className="section-label-right">{right}</span> : null}
    </div>
  );
}
