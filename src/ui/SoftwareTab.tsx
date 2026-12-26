import { memo, useEffect, useRef, useState } from 'react';
import {
  FIRMWARE_SNIPPET,
  PIPELINE_STEPS,
  PYTHON_SNIPPET,
  SERIAL_FRAMES,
  SOFTWARE_DEPLOYMENT,
  SOFTWARE_LAYERS,
} from '../config/software';
import { PID_GAINS } from '../sim';
import { Icon, UI } from './icons';
import { SectionLabel } from './bits';

type CodeTab = 'python' | 'firmware' | 'serial';

const CHAIN = ['Camera 1080p', 'OpenCV', 'YOLO / HSV', 'PID pan+tilt', 'pyserial 115 200', 'ESP32', 'Bus adapter', 'STS3215 ×2'];

export const SoftwareTab = memo(function SoftwareTab() {
  const [codeTab, setCodeTab] = useState<CodeTab>('python');
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const code = codeTab === 'python' ? PYTHON_SNIPPET : codeTab === 'firmware' ? FIRMWARE_SNIPPET : '';

  const copyCode = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="tab-body">
      <div className="panel-intro">
        <strong>Software architecture</strong>
        <p>
          Python on the host closes the vision → PID loop, then streams setpoints over USB serial to the controller
          firmware, which packetises them onto the daisy-chained servo bus.
        </p>
      </div>

      <div className="sw-chain" aria-label="Data pipeline summary">
        {CHAIN.map((c, i) => (
          <span key={c} className="sw-chain-item">
            <span className="sw-chain-chip">{c}</span>
            {i < CHAIN.length - 1 && <UI.ChevronRight size={12} className="sw-chain-arrow" />}
          </span>
        ))}
      </div>

      <SectionLabel right={<span className="mono-dim">Kp {PID_GAINS.kp} · Ki {PID_GAINS.ki} · Kd {PID_GAINS.kd}</span>}>
        Stack & layers
      </SectionLabel>
      {SOFTWARE_LAYERS.map((layer) => (
        <details key={layer.id} className="sw-layer" open>
          <summary>
            <div className="sw-layer-title">
              <span className="sw-layer-name">{layer.title}</span>
              <span className="sw-layer-sub">{layer.subtitle}</span>
            </div>
            <UI.ChevronDown size={14} className="sw-caret" />
          </summary>
          <div className="sw-items">
            {layer.items.map((it) => (
              <div key={it.name} className="sw-item">
                <div className="sw-item-head">
                  <span className="sw-item-name">{it.name}</span>
                  <span className="sw-item-role">{it.role}</span>
                </div>
                <p>{it.detail}</p>
              </div>
            ))}
          </div>
        </details>
      ))}

      <SectionLabel>Processing pipeline</SectionLabel>
      <ol className="sw-pipeline">
        {PIPELINE_STEPS.map((step, i) => (
          <li key={step.id} className="sw-step">
            <span className="sw-step-num">{String(i + 1).padStart(2, '0')}</span>
            <div className="sw-step-body">
              <div className="sw-step-head">
                <span className="sw-step-label">{step.label}</span>
                <span className="sw-step-tech">{step.tech}</span>
              </div>
              <div className="sw-step-detail">{step.detail}</div>
            </div>
          </li>
        ))}
      </ol>

      <SectionLabel>Edge deployment targets</SectionLabel>
      <div className="sw-table" role="table" aria-label="Deployment targets">
        <div className="sw-tr sw-th" role="row">
          <span role="columnheader">Host</span>
          <span role="columnheader">Detection</span>
          <span role="columnheader">Expected</span>
        </div>
        {SOFTWARE_DEPLOYMENT.map((d) => (
          <div key={d.platform} className="sw-tr" role="row">
            <span role="cell">
              <strong>{d.platform}</strong>
              <em>{d.note}</em>
            </span>
            <span role="cell">{d.detection}</span>
            <span role="cell">{d.expected}</span>
          </div>
        ))}
      </div>

      <SectionLabel
        right={
          codeTab !== 'serial' ? (
            <button className="btn btn-tiny" onClick={copyCode}>
              {copied ? <UI.Check size={12} /> : <UI.Copy size={12} />} {copied ? 'Copied' : 'Copy'}
            </button>
          ) : undefined
        }
      >
        Reference excerpts
      </SectionLabel>
      <div className="code-tabs" role="tablist" aria-label="Code excerpts">
        {(
          [
            ['python', 'Python host', UI.Terminal],
            ['firmware', 'ESP32 firmware', UI.Cpu],
            ['serial', 'Serial frames', UI.Radio],
          ] as Array<[CodeTab, string, typeof UI.Terminal]>
        ).map(([id, label, TabIcon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={codeTab === id}
            className={`code-tab ${codeTab === id ? 'active' : ''}`}
            onClick={() => setCodeTab(id)}
          >
            <TabIcon size={13} /> {label}
          </button>
        ))}
      </div>

      {codeTab === 'serial' ? (
        <div className="serial-frames">
          {SERIAL_FRAMES.map((f, i) => (
            <div key={i} className="serial-frame">
              <span className={`sf-dir ${f.dir.includes('bus') ? 'bus' : f.dir.includes('host → ctrl') ? 'tx' : 'rx'}`}>
                {f.dir}
              </span>
              <code>{f.example}</code>
              <span className="sf-note">{f.note}</span>
            </div>
          ))}
          <p className="hint-text">
            Host ↔ ESP32 over USB CDC at 115 200 baud, 50 Hz setpoints. Controller ↔ servos over half-duplex TTL at
            1 Mbps. The watchdog in firmware drops torque if no setpoint arrives for 250 ms.
          </p>
        </div>
      ) : (
        <pre className="code-block" tabIndex={0}>
          <code>{code}</code>
        </pre>
      )}

      <p className="hint-text sw-footnote">
        <Icon name="Info" size={12} /> OpenCV + YOLOv8n are shown as representative excerpts. The in-browser simulation
        reproduces the same detection → PID → serial → bus data flow deterministically without requiring a GPU.
      </p>
    </div>
  );
});
