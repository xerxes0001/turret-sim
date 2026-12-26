import { useEffect, useRef, type RefObject } from 'react';
import type { DetectionMode, SimSnapshot } from '../sim/types';
import { ErrorChart } from './ErrorChart';
import { SectionLabel, STATE_META, fmtClock, fmtNum, fmtSigned } from './bits';
import { UI } from './icons';

interface TrackerHudProps {
  snap: SimSnapshot | null;
  feedRef: RefObject<HTMLCanvasElement | null>;
  cameraName: string;
  targetSpeed: number;
  onPause: () => void;
  onOcclude: () => void;
  onReset: () => void;
  onMode: (mode: DetectionMode) => void;
  onAutoLoss: (v: boolean) => void;
  onSpeed: (v: number) => void;
}

const SPEEDS: Array<{ v: number; label: string }> = [
  { v: 0.6, label: '0.6×' },
  { v: 1, label: '1×' },
  { v: 1.6, label: '1.6×' },
];

function PidAxis({
  name,
  p,
  i,
  d,
  out,
  limit,
  tone,
}: {
  name: string;
  p: number;
  i: number;
  d: number;
  out: number;
  limit: number;
  tone: 'amber' | 'cyan';
}) {
  const pct = Math.min(1, Math.abs(out) / limit) * 50;
  return (
    <div className={`pid-axis pid-${tone}`}>
      <div className="pid-axis-head">
        <span className="pid-axis-name">{name}</span>
        <span className="pid-axis-out">
          {fmtSigned(out, 1)} <small>deg/s</small>
        </span>
      </div>
      <div className="pid-bar" aria-hidden="true">
        <span className="pid-bar-zero" />
        <span
          className="pid-bar-fill"
          style={
            out >= 0
              ? { left: '50%', width: `${pct}%` }
              : { right: '50%', width: `${pct}%` }
          }
        />
        <span className="pid-bar-limit pid-bar-l">{`−${limit}`}</span>
        <span className="pid-bar-limit pid-bar-r">{`+${limit}`}</span>
      </div>
      <div className="pid-terms">
        <span>
          P <b>{fmtSigned(p, 2)}</b>
        </span>
        <span>
          I <b>{fmtSigned(i, 2)}</b>
        </span>
        <span>
          D <b>{fmtSigned(d, 3)}</b>
        </span>
      </div>
    </div>
  );
}

export function TrackerHud({
  snap,
  feedRef,
  cameraName,
  targetSpeed: speed,
  onPause,
  onOcclude,
  onReset,
  onMode,
  onAutoLoss,
  onSpeed,
}: TrackerHudProps) {
  const logRef = useRef<HTMLDivElement | null>(null);
  const logLen = snap?.serial.log.length ?? 0;
  const lastLogT = logLen ? snap!.serial.log[logLen - 1].t : 0;

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logLen, lastLogT]);

  const meta = snap ? STATE_META[snap.state] : null;
  const log = snap ? snap.serial.log.slice(-36) : [];
  const paused = snap?.paused ?? false;
  const mode = snap?.mode ?? 'yolo';
  const autoLoss = snap?.autoLoss ?? true;
  const gains = snap?.pidGains ?? { kp: 0.44, ki: 0.16, kd: 0.015 };

  const targetStatus = (() => {
    if (!snap) return { text: '—', cls: '' };
    if (snap.state === 'lost') return { text: `LOST ${snap.lostFor.toFixed(1)} s`, cls: 'bad' };
    if (snap.target.occluded)
      return { text: `OCCLUDED ${Math.max(0, snap.occludedRemaining).toFixed(1)} s`, cls: 'warn' };
    if (snap.target.visible) return { text: 'ACQUIRED', cls: 'ok' };
    if (snap.state === 'searching') return { text: 'NO CANDIDATE', cls: 'warn' };
    return { text: 'CONFIRMING', cls: 'info' };
  })();

  return (
    <section className="tracker panel" aria-label="AI tracking telemetry and controls">
      <div className="panel-head tracker-head">
        <div>
          <div className="panel-eyebrow">AI Tracking · Live Simulation</div>
          <div className="tracker-title">Closed-loop vision → PID → bus servos</div>
        </div>
        <div className="state-pills">
          {paused && <span className="pill pill-paused">PAUSED</span>}
          <span className={`pill pill-${meta?.tone ?? 'muted'}`} aria-live="polite">
            <span className="pill-dot" />
            {meta?.label ?? 'BOOTING'}
          </span>
        </div>
      </div>

      <div className="hud-scroll">
        {/* ------------------------------------------------ live camera feed */}
        <div className="feed-wrap" aria-label="Synthetic camera feed with detection overlays">
          <canvas ref={feedRef} width={640} height={360} className="feed-canvas" />
          <span className="corner c-tl" aria-hidden="true" />
          <span className="corner c-tr" aria-hidden="true" />
          <span className="corner c-bl" aria-hidden="true" />
          <span className="corner c-br" aria-hidden="true" />
          <div className="feed-top">
            <span className="feed-tag">
              <span className="feed-rec" /> CAM-01 · {cameraName}
            </span>
            <span className="feed-tag mono">{snap ? `T+${fmtClock(snap.time)}` : 'T+--:--'}</span>
          </div>
          <div className="feed-bottom">
            <span className={`feed-tag feed-mode ${mode === 'yolo' ? 'yolo' : 'hsv'}`}>
              {mode === 'yolo' ? 'YOLOv8n · object detection' : 'OpenCV HSV · colour tracking'}
            </span>
            <span className="feed-tag mono">
              640×360 · {snap ? snap.frame.fovH.toFixed(0) : '--'}° HFOV
            </span>
          </div>
          {paused && (
            <div className="feed-paused">
              <UI.Pause size={22} />
              <span>SIMULATION PAUSED</span>
            </div>
          )}
        </div>

        <div className={`status-line ${meta ? `tone-${meta.tone}` : ''}`}>
          <UI.ScanEye size={14} />
          <span>{snap ? snap.message : 'Initialising tracker…'}</span>
        </div>

        {/* ------------------------------------------------ telemetry tiles */}
        <div className="tiles">
          <div className="tile">
            <span className="tile-label">Pan angle</span>
            <span className="tile-value">{snap ? `${fmtSigned(snap.panDeg, 1)}°` : '—'}</span>
            <span className="tile-sub">{snap ? `rate ${fmtSigned(snap.panVel, 1)}°/s` : ''}</span>
          </div>
          <div className="tile">
            <span className="tile-label">Tilt angle</span>
            <span className="tile-value">{snap ? `${fmtSigned(snap.tiltDeg, 1)}°` : '—'}</span>
            <span className="tile-sub">{snap ? `rate ${fmtSigned(snap.tiltVel, 1)}°/s` : ''}</span>
          </div>
          <div className="tile">
            <span className="tile-label">Inference</span>
            <span className="tile-value">{snap ? `${fmtNum(snap.stats.inferenceMs, 1)} ms` : '—'}</span>
            <span className="tile-sub">{snap ? `${Math.round(snap.stats.fps)} fps · ${snap.stats.frames} frames` : ''}</span>
          </div>
          <div className="tile tile-amber">
            <span className="tile-label">Error X (pixels)</span>
            <span className="tile-value">{snap ? `${fmtSigned(snap.errorPx.x, 1)} px` : '—'}</span>
            <span className="tile-sub">{snap ? `${fmtSigned(snap.errorDeg.x, 2)}° azimuth` : ''}</span>
          </div>
          <div className="tile tile-cyan">
            <span className="tile-label">Error Y (pixels)</span>
            <span className="tile-value">{snap ? `${fmtSigned(snap.errorPx.y, 1)} px` : '—'}</span>
            <span className="tile-sub">{snap ? `${fmtSigned(snap.errorDeg.y, 2)}° elevation` : ''}</span>
          </div>
          <div className="tile">
            <span className="tile-label">Confidence</span>
            <span className="tile-value">
              {snap && snap.confidence !== null ? `${Math.round(snap.confidence * 100)}%` : '—'}
            </span>
            <span className="tile-sub">
              {snap ? `${snap.detections.length} box${snap.detections.length === 1 ? '' : 'es'} · ${snap.mode === 'yolo' ? 'YOLO' : 'HSV'}` : ''}
            </span>
          </div>
        </div>

        <div className="target-line">
          <div className="target-line-left">
            <UI.Crosshair size={14} />
            <span className="target-name">{snap?.target.label ?? 'foam_ball'}</span>
            <span className="target-coords mono">
              {snap
                ? `az ${fmtSigned(snap.target.az, 1)}° · el ${fmtSigned(snap.target.el, 1)}°`
                : 'az — · el —'}
            </span>
          </div>
          <span className={`chip-status ${targetStatus.cls}`}>{targetStatus.text}</span>
        </div>

        {/* ------------------------------------------------ PID */}
        <SectionLabel right={<span className="mono-dim">image px → deg/s</span>}>PID controller</SectionLabel>
        <div className="gains-row">
          <span className="gain-chip">
            Kp <b>{gains.kp.toFixed(2)}</b>
          </span>
          <span className="gain-chip">
            Ki <b>{gains.ki.toFixed(2)}</b>
          </span>
          <span className="gain-chip">
            Kd <b>{gains.kd.toFixed(3)}</b>
          </span>
          <span className="gain-note">anti-windup · derivative filter · dead-band</span>
        </div>
        <div className="pid-grid">
          <PidAxis
            name="PAN · ID 1"
            p={snap?.pid.panP ?? 0}
            i={snap?.pid.panI ?? 0}
            d={snap?.pid.panD ?? 0}
            out={snap?.pid.panOut ?? 0}
            limit={40}
            tone="amber"
          />
          <PidAxis
            name="TILT · ID 2"
            p={snap?.pid.tiltP ?? 0}
            i={snap?.pid.tiltI ?? 0}
            d={snap?.pid.tiltD ?? 0}
            out={snap?.pid.tiltOut ?? 0}
            limit={26}
            tone="cyan"
          />
        </div>

        {/* ------------------------------------------------ error chart */}
        <SectionLabel
          right={
            <span className="legend-inline">
              <span className="legend-dot legend-amber" /> err X
              <span className="legend-dot legend-cyan" /> err Y
            </span>
          }
        >
          Tracking error · 8 s window
        </SectionLabel>
        <div className="chart-card">
          <ErrorChart history={snap?.history ?? []} />
        </div>

        {/* ------------------------------------------------ controls */}
        <SectionLabel right={<span className="mono-dim">lens: {cameraName}</span>}>Simulation controls</SectionLabel>
        <div className="sim-controls">
          <div className="sim-row">
            <button className={`btn ${paused ? 'btn-primary' : 'btn-soft'}`} onClick={onPause}>
              {paused ? <UI.Play size={14} /> : <UI.Pause size={14} />}
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button className="btn btn-warn" onClick={onOcclude} title="Hide the target for ~3.4 s to force loss → search → reacquisition">
              <UI.Alert size={14} /> Simulate target loss
            </button>
            <button className="btn btn-ghost btn-icon-only" onClick={onReset} title="Reset simulation (time, pose, PID, logs)" aria-label="Reset simulation">
              <UI.Refresh size={15} />
            </button>
          </div>

          {snap && snap.occludedRemaining > 0 && (
            <div className="hold-bar" aria-hidden="true">
              <span className="hold-fill" style={{ width: `${Math.min(1, snap.occludedRemaining / 3.4) * 100}%` }} />
              <span className="hold-text">Target occluded — {snap.occludedRemaining.toFixed(1)} s remaining</span>
            </div>
          )}

          <div className="seg-row">
            <span className="seg-label">Detector</span>
            <div className="seg" role="group" aria-label="Detection mode">
              <button
                className={`seg-btn ${mode === 'yolo' ? 'active' : ''}`}
                aria-pressed={mode === 'yolo'}
                onClick={() => onMode('yolo')}
                title="YOLO-style CNN detector: class labels + confidence"
              >
                <UI.Sparkles size={13} /> YOLO · AI
              </button>
              <button
                className={`seg-btn ${mode === 'color' ? 'active' : ''}`}
                aria-pressed={mode === 'color'}
                onClick={() => onMode('color')}
                title="OpenCV HSV colour tracking (orange foam target only, lower confidence)"
              >
                <UI.Eye size={13} /> Colour · HSV
              </button>
            </div>
          </div>

          <div className="seg-row">
            <span className="seg-label">Target speed</span>
            <div className="seg" role="group" aria-label="Target speed">
              {SPEEDS.map((s) => (
                <button
                  key={s.v}
                  className={`seg-btn ${Math.abs(speed - s.v) < 0.01 ? 'active' : ''}`}
                  aria-pressed={Math.abs(speed - s.v) < 0.01}
                  onClick={() => onSpeed(s.v)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <button
            className={`switch-row ${autoLoss ? 'on' : ''}`}
            role="switch"
            aria-checked={autoLoss}
            onClick={() => onAutoLoss(!autoLoss)}
          >
            <span className="switch" aria-hidden="true">
              <span className="switch-knob" />
            </span>
            <span className="switch-text">
              <b>Auto target loss</b>
              <small>Randomly occludes the target to demo loss → search → reacquisition</small>
            </span>
          </button>
        </div>

        {/* ------------------------------------------------ serial monitor */}
        <SectionLabel
          right={
            <span className="mono-dim">
              {snap ? `${snap.serial.baudHost.toLocaleString('en-US')} baud host · ${(snap.serial.baudBus / 1e6).toFixed(0)} Mbps bus` : 'USB CDC · TTL bus'}
            </span>
          }
        >
          Serial monitor
        </SectionLabel>
        <div className="serial-meta">
          <span className="sm-pill tx">TX→ {snap?.serial.txCount ?? 0}</span>
          <span className="sm-pill rx">RX← {snap?.serial.rxCount ?? 0}</span>
          <span className="sm-pill bus">BUS {snap?.serial.busCount ?? 0}</span>
          <span className="sm-last" title={snap?.serial.lastRx}>
            {snap?.serial.lastRx || 'awaiting telemetry…'}
          </span>
        </div>
        <div className="serial-log" ref={logRef} role="log" aria-label="Serial traffic log">
          {log.length === 0 && <div className="serial-empty">Waiting for host ↔ controller frames…</div>}
          {log.map((e, i) => (
            <div key={`${e.t}-${i}-${e.dir}`} className={`serial-line sl-${e.dir}`}>
              <span className="sl-t">{e.t.toFixed(2).padStart(6, ' ')}</span>
              <span className="sl-dir">{e.dir === 'tx' ? 'TX→' : e.dir === 'rx' ? 'RX←' : 'BUS'}</span>
              <span className="sl-text">{e.text}</span>
            </div>
          ))}
        </div>

        {snap && (
          <div className="hud-stats">
            <span>
              <b>{fmtNum(snap.stats.uptime, 0)} s</b> uptime
            </span>
            <span>
              <b>{fmtNum(snap.stats.trackingTime, 1)} s</b> on target
            </span>
            <span>
              <b>{snap.stats.losses}</b> losses
            </span>
            <span>
              <b>{snap.stats.reacquisitions}</b> reacquired
            </span>
            <span>
              avg |err| <b>{fmtNum(snap.stats.avgAbsErrorPx, 1)} px</b>
            </span>
            <span>
              link <b className={snap.stats.linkOk ? 'ok-text' : 'bad-text'}>{snap.stats.linkOk ? 'OK' : 'PAUSED'}</b>
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
